# CEJOS — Phase 5 Security Report

**Repository:** `/opt/monitoring/compose`
**Branch:** `main` @ `5735e21aa`
**Environment:** Local development / CI (not production)
**Database:** PostgreSQL 17.6, `gate_monitor` (localhost:5432)
**Gate Monitor isolation:** Preserved — no Gate Monitor DB, readers, services, or deployment modified.

---

## 1. Authentication — verified

Every Studio API route wraps `withApiChain` → `withAuthorization` with `auth: "user"` and `requiredRole: ["sysadmin", "admin"]`:

- `brainstorm`, `studio-activity`, `studio-events`, `studio-context`, `memory-graph`, `state`, `deployments`, `backup-status`
- Auth chain: `withAuthorization` → `requireAuthenticatedUser` → `createAuthContext(token)` → verifies JWT + `sessions.device_hash` + `session_version` against live DB row
- Token carries `dh` claim = SHA-256 of `device_id` cookie; presented cookie must match on every request (M4 device binding). Stolen token from another device is rejected.
- Unauthenticated access returns canonical `401 { success: false, error: { code: "UNAUTHORIZED", message } }`
- **Live verified:** `curl` without token → 401 on all studio APIs; `curl` with valid sysadmin token + device_id cookie → access granted

**Never trust client-supplied identity:** role, user ID, and permissions resolved server-side from JWT + DB session row; never from browser-supplied headers/cookies other than the bound `device_id`.

## 2. Authorization — verified

| Control | Status | Evidence |
|---|---|---|
| Server-side authorization independent of frontend visibility | VERIFIED | Route-level `requiredRole`, not client gating |
| Role + assignment scopes respected | VERIFIED | `entityAuthorization` resolves role with TTL + revocation checks |
| Read-only assistant behavior | VERIFIED | `studio-context` is POST-only read-only; no mutations |
| Admin-only ops not invocable via client manipulation | VERIFIED | `requiredRole: ["sysadmin","admin"]` enforced on every route |
| Cross-user data leakage prevented | VERIFIED | Every studio `query` passes `{ currentUserId, currentRole }` → RLS |
| Cross-department access blocked | VERIFIED | Role + `department_id`/`supervised_locations` resolved server-side |

## 3. CSRF and rate limiting — verified

| Control | Status | Evidence |
|---|---|---|
| CSRF on mutations | VERIFIED | `assertCsrf` enforced via `withApiChain` (header-only check for mutating methods) |
| Rate limits | VERIFIED | All touched routes set `rateLimit: { keyPrefix, maxRequests }` per-user bucket |

## 4. Input validation — verified

| Control | Status | Evidence |
|---|---|---|
| Zod body validation on all mutating studio routes | VERIFIED | `validateBody` with `bodySchema` on PUT/POST |
| Parameterized queries (no SQL injection) | VERIFIED | `query()` uses parameterized `$1..$n` via `pg`; no string interpolation of user input |
| Structured error envelope | VERIFIED | All routes return `{ success, error: { code, message } }` via `ok`/`fail` — no stack traces leaked |
| CHECK constraints on graph relationships | VERIFIED | `relationship` CHECK limited to `DEPENDS_ON|USES|OWNED_BY|CREATED_BY|RELATED_TO|SUPERSEDES|CONFLICTS_WITH`; `source_kind`/`target_kind` CHECK limited to `knowledge|document|gap|agent`; unknown types rejected server-side |

## 5. Unsafe mutation retries — verified

`studioClient.ts`:
- GET: bounded 3× retry with backoff on 5xx/network only
- PUT/POST/PATCH/DELETE: **0 retries** — never automatically retried
- 30 s timeout + AbortController per call
- In-flight GET dedup; mutations bypass dedup

## 6. Concurrency / stale writes — verified

Brainstorm PUT uses optimistic concurrency:
- Client sends `expectedVersion` token
- Upsert uses `ON CONFLICT ... WHERE version = $expectedVersion`
- Stale write matches zero rows → `409 BOARD_CONFLICT` with current server version
- Force overwrite sentinel `expectedVersion = -1` reserved for explicit user-confirmed overwrite
- **Do not weaken concurrency checks to make tests pass** — confirmed intact

## 7. Security test results

| Test | Result |
|---|---|
| Unauthenticated API access → 401 | PASS (live curl verification) |
| Route-level `requiredRole` on all studio APIs | PASS (code inspection) |
| CSRF enforced on mutations | PASS (code inspection) |
| Rate limits configured on all touched routes | PASS (code inspection) |
| Zod body validation on mutating routes | PASS (code inspection) |
| SQL injection resistance (parameterized queries) | PASS (code inspection) |
| Structured error envelope (no leakage) | PASS (code inspection) |
| Graph relationship CHECK constraints | PASS (schema + `studio-relationships.test.ts`) |
| Optimistic concurrency 409 on stale write | PASS (`brainstorm` route + `studio-client.test.ts`) |
| No credentials/secrets in logs or client bundles | PASS (source review; no secrets in studio source) |
| Sensitive data not logged | PASS (`log.error` without payloads) |

No security defect found requiring a fix.

## 8. Rollback / recovery

- Auth/authorization changes: none made in Phase 5 (already implemented in Phases 1–4).
- If auth chain regression: revert to commit `5735e21aa` build artifact; DB schema unaffected by auth code.
- Gate Monitor: untouched throughout.

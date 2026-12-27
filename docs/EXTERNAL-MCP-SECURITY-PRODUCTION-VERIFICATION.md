# CEJOS External MCP Security — Production Verification Guide

**Single source of truth.** Supersedes `EXTERNAL-MCP-SECURITY-EVIDENCE.md` and
`phase-verification/external-mcp-security-EXT-MCP-SEC-001.md` (both deleted).

**Date:** 2026-12-27 · **Phase:** External MCP Security (Phases 1–8) · **ID:** EXT-MCP-SEC-001

**Production status:** UNTOUCHED. All work is development-only. No production
DB, OAuth client, secret, or service was touched. No services were started.

---

## 1. What was built (and where)

### 1.1 Security modules — `src/lib/mcp/security/`

| Module | Purpose |
|---|---|
| `client-registry.ts` | External client identity, scopes, redirect URIs, expiry, status; independent suspend/revoke/reactivate; global kill switch; `hydrateClientFromDb` |
| `request-authorization.ts` | Per-request decision: kill switch → client → user → tool → role family → scope. Client-supplied values never trusted |
| `dlp.ts` | Page/offset caps, per-client/user quotas, enumeration detection, response-size caps, sensitive-field redaction |
| `telemetry.ts` | Low-cardinality metrics + correlation IDs; strips tokens/secrets/payloads from events |
| `audit-trail.ts` | Append-only SHA-256 hash-chained audit records; independent verification |
| `threat-detection.ts` | 8 detection rules, configurable thresholds, risk scoring, evidence |
| `security-pipeline.ts` | Orchestrates all layers per request; denied requests never invoke handlers |
| `incident-response.ts` | Kill switch, narrowest-scope containment, evidence preservation, incident log |
| `persistence.ts` | DB hooks for client registry + audit trail (best-effort, failure recorded) |

### 1.2 Wiring (the actual request path)

- `src/lib/mcp/server-factory.ts` — every tool invocation routes through
  `runExternalSecurityPipeline()`. Accepts an `ExternalMcpClientContext`;
  deny-safe default (`clientStatus ?? "revoked"`).
- `src/app/api/mcp/route.ts` — kill switch (fail-closed, before auth) → rate
  limit → Bearer auth → client identity resolution (`X-CEJOS-Client-Id` header
  → `getExternalClient()`), passes context to the factory.
- `src/app/api/admin/external-mcp/clients/route.ts` — register/suspend/revoke/
  reactivate clients (admin/sysadmin only).
- `src/app/api/admin/external-mcp/kill-switch/route.ts` — engage/disengage the
  emergency kill switch (admin/sysadmin only).
- `database/migrations/20281229000001_external_mcp_security.sql` — additive
  tables `external_mcp_clients`, `external_mcp_audit` (append-only),
  `external_mcp_incidents`; RLS enabled; UPDATE/DELETE revoked on audit.

### 1.3 Test suites (116 tests, 12 files, all non-vacuous, RED-first)

`tests/unit/`: `external-client-registry` (12), `external-security-telemetry`
(9), `external-security-audit` (10), `external-request-authorization` (14),
`external-dlp` (16), `external-threat-detection` (14),
`external-security-pipeline` (11), `external-incident-response` (11),
`external-mcp-readonly` (5), `external-security-pipeline-integration` (4),
`external-threat-wiring` (3), `external-security-persistence` (7).

Run: `npx vitest run tests/unit/external-*.test.ts`

---

## 2. Independent verification (performed)

A code-reviewer subagent independently audited the wiring. Verdict:
**DEFECT_FOUND** → all 6 findings repaired and re-verified:

1. Pipeline wired but route never supplied client context → **fixed** (route resolves client from registry).
2. Insecure `clientStatus ?? "active"` default → **fixed** (`?? "revoked"`).
3. Threat detection + persistence dead code → **fixed** (pipeline + route feed the detector; persistence hooks installed).
4. `enforcePageLimits` validated hardcoded values → **fixed** (validates real args).
5. No production path to engage kill switch / register clients → **fixed** (admin routes).
6. Integration test vacuous → **fixed** (asserts allowed AND denied directions).

---

## 3. Production / test-server verification steps

Perform these on the **test server** (never production). Each step has a
pass/fail check.

### Step 1 — Apply the migration
```bash
psql "$DATABASE_URL" -f database/migrations/20281229000001_external_mcp_security.sql
```
**Pass:** tables `external_mcp_clients`, `external_mcp_audit`,
`external_mcp_incidents` exist; RLS enabled; `UPDATE`/`DELETE` revoked on
`external_mcp_audit`.

### Step 2 — Install persistence hooks at bootstrap
Call `installSecurityPersistence()` and `loadPersistedClients()` during app
startup (e.g. in the gateway bootstrap or an instrumentation hook).
**Pass:** registering a client writes a row to `external_mcp_clients`; an
allowed tool call writes a row to `external_mcp_audit`.

### Step 3 — Register a test client
```bash
curl -X POST https://<test-host>/api/admin/external-mcp/clients \
  -H "Authorization: Bearer <admin-token>" -H "Content-Type: application/json" \
  -d '{"name":"Test Client","ownerId":"<user-uuid>","redirectUris":["https://test.example.com/cb"],"scopes":["academic:read"]}'
```
**Pass:** 201 with a `clientSecret` (shown once). A row appears in
`external_mcp_clients` with a hashed secret (no plaintext).

### Step 4 — Invoke a tool through the gateway (allowed path)
```bash
curl -X POST https://<test-host>/api/mcp \
  -H "Authorization: Bearer <user-token>" \
  -H "X-CEJOS-Client-Id: <client-id>" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"academic.get_my_profile","arguments":{}}}'
```
**Pass:** tool returns data (not a denial). An `allowed` audit row exists in
`external_mcp_audit` with a valid hash chain.

### Step 5 — Verify fail-closed denials
- Omit `X-CEJOS-Client-Id` → denial `missing_client_identity`.
- Use a revoked client → denial `client_revoked`.
- Use a scope that mismatches the tool → denial `missing_scope`.
**Pass:** each denial produces a `denied` audit row and increments
`authorization_denials_total`.

### Step 6 — Verify the kill switch
```bash
curl -X POST https://<test-host>/api/admin/external-mcp/kill-switch \
  -H "Authorization: Bearer <admin-token>" -H "Content-Type: application/json" \
  -d '{"action":"engage","reason":"test","incidentId":"INC-TEST-1"}'
```
**Pass:** subsequent `/api/mcp` requests return 503 "External MCP access is
currently disabled". Disengage restores access. The tool registry is NOT
emptied by the kill switch (independent of tools).

### Step 7 — Verify audit integrity
```bash
# In a Node REPL or test: import verifyAuditChain and run it against records
# read back from external_mcp_audit. Tamper with one row (UPDATE is revoked,
# so do it as superuser in a transaction) and confirm verification fails.
```
**Pass:** intact chain verifies; a modified/inserted/deleted row breaks it.

### Step 8 — Cross-user / cross-department isolation
With two test users in different departments, confirm user A's client cannot
invoke a tool scoped to user B's data. **Pass:** denial with the appropriate
reason; no data leakage.

### Step 9 — Rate limiting + threat detection
Send >120 requests/min from one client → 429. Send repeated invalid tokens →
`authentication_attack` alert in `evaluateThreats()`. **Pass:** both observed.

---

## 4. Residual risks (explicit — do not claim fixed)

1. **Token audience not validated.** CEJOS access tokens carry no `aud` claim.
   A token for another service could in principle be presented. Needs an
   audience claim at issuance + gateway validation (shared auth layer).
2. **No OAuth 2.1 / PKCE flow.** Gateway accepts CEJOS Bearer tokens +
   `X-CEJOS-Client-Id` only. Full MCP OAuth (registration, consent, PKCE S256,
   redirect-URI validation at the auth layer) is future work.
3. **DB read-only credential / read replica not applied.** Read-only
   enforcement is at registry + service layer, not the DB credential.
4. **Threat-detection thresholds are defaults**, not calibrated against real
   baseline traffic.
5. **Prometheus/Grafana export not wired.** `setMetricsExporterHook` exists but
   is not connected to the monitoring stack.
6. **Frontend Security Operations UI not built** (phase 9).
7. **Integration/security testing on a live stack not performed** — this guide
   (Section 3) is the procedure; it has NOT been executed.

---

## 5. Requirement status

| Area | Status |
|---|---|
| Client identity registry | Implemented + unit tested |
| Per-request authorization | Implemented + unit tested + wired |
| Read-only registry (default-deny) | Implemented + unit tested + wired |
| DLP | Implemented + unit tested + wired |
| Telemetry + correlation IDs | Implemented + unit tested + wired |
| Audit trail (hash chain) | Implemented + unit tested + wired + DB hook |
| Threat detection | Implemented + unit tested + wired (fed by pipeline + route) |
| Incident response + kill switch | Implemented + unit tested + wired + admin API |
| DB persistence (clients/audit) | Implemented (hook) + unit tested; **activation requires Step 2** |
| Frontend Security Operations UI | **Not implemented** (phase 9) |
| Live integration testing | **Blocked** — procedure in Section 3, not executed |
| OAuth 2.1 / PKCE | **Not implemented** |
| Token audience validation | **Not implemented** |

---

## 6. Final status

**BLOCKED** on live verification. All code is implemented, unit tested
(116 tests, non-vacuous), wired into the request path, and independently
reviewed (defects found → repaired → re-verified). The phase cannot be marked
COMPLETED until Section 3 is executed on the test server and passes.

**Production remains untouched.**
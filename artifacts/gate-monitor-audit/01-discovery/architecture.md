# Gate Monitor — Server Architecture
_Evidence-cited trace. All paths relative to `/Users/akarsh/monitoring`._

## 1. The 4-layer server stack (`src/server/`)

Strict layering, verified by `scripts/verify-layering.js` (`npm run verify:phase2`, see `package.json`).
Layer imports flow one direction only: **http → policy → services → repositories**.

```
src/server/
├── http/          # Layer 1: route-handler plumbing (errors, response, auth, guards)
├── policy/        # Layer 2: pure domain rules (no I/O)
├── services/      # Layer 3: orchestration (calls policy + repositories, writes audit)
└── repositories/  # Layer 4: data access (Postgres queries, Supabase reads)
```

### Layer 4 — repositories (`src/server/repositories/`, ~30 files)
Thin data-access functions, one file per concern. Examples:
- `gates/findById.ts`, `gates/findAll.ts`
- `lockdown/findActive.ts`, `lockdown/resolveSubjectAttrs.ts`
- `occupancy/findActive.ts`, `occupancy/findByUserId.ts`, `occupancy/findHistory.ts`, `occupancy/findZones.ts`
- `scans/create.ts`, `scans/findById.ts`, `scans/findLastByUserId.ts`
- `login-attempts/findByKey.ts`, `login-attempts/upsert.ts`
- `analytics/traffic.ts`, `analytics/sustainability.ts`, `analytics/webhooks.ts`
- `audit/insert.ts`
- All use `query` / `withTransaction` from `src/lib/postgres.ts` (`query` is a pg Pool
  query helper, `withTransaction` at `src/lib/postgres.ts:219`).

### Layer 3 — services (`src/server/services/`, ~36 files)
Orchestration: validate input → call policy → call repositories → write audit row.
- `scan/record.ts` — the canonical scan-record flow (see §5)
- `scan/same-direction-guard.ts` — prevents IN/IN or OUT/OUT dupes
- `occupancy/current.ts`, `occupancy/history.ts`, `occupancy/occupancy.ts`
- `auth/lockout.ts`
- `audit/write.ts`
- `autonomous/*` — autonomous agent sub-domain (approval-routing, course-registration,
  curriculum-studio, master-executor, policy-console, registration-retention,
  scanner/extractor, vision/visualGateway)
- `autopilot/client.ts`

### Layer 2 — policy (`src/server/policy/`, ~16 files)
Pure functions, no I/O. Importable anywhere:
- `gate-access.ts` — `assertOperatorGateMatch` (operator must scan at assigned gate;
  admins/sysadmins/principals exempt; supervisors scoped to supervised gates;
  `checkBackGateGeo` for back-gate geo-fencing; `DEFAULT_GATE_ID` fallback for
  unassigned operators)
- `gate-schedule.ts` — `checkGateSchedule` (open/closed hours enforcement)
- `lockdown.ts` — `matchActiveLockdown`, `buildLockdownSubject`, `assertNotLockedOut`
- `lockout.ts` — login lockout policy
- `routes.ts` — `ALL_ROLES` (31 roles) + `getDefaultRouteForRole` (login redirect map)
- `roles.ts` — role hierarchy
- `student-exit.ts` — exit-reason policy
- `attendance-verdict.ts` — attendance computation
- `dates.ts`, `anomalies.ts`, `passwords.ts`
- `mess/token.ts`, `mess/test.ts` — mess token policy

### Layer 1 — http (`src/server/http/`, 5 files)
- `errors.ts` — typed error classes: `AppError`, `BadRequestError`, `ConflictError`,
  `ForbiddenError`, `LockedError`, `NotFoundError`, `ServiceUnavailableError`
- `response.ts` — `ok(data)` / `fail(code, message, status)` helpers
- `mutation-guard.ts` — `withMutationGuard(handler)` (see §2)
- `cron-auth.ts` — `requireCronAuth(req)` (see §3)
- `trusted-headers.ts` — header trust boundary

## 2. Auth spine: `withApiChain` + `withMutationGuard`

### `src/lib/api-chain.ts` (the canonical authenticated path)
```
GET  → withAuthorization → withRateLimit → [assertCsrf] → [validateBody] → handler → handleApiError
POST → same chain + assertCsrf on mutating verbs
```
Composes (in order, outermost→innermost):
1. `withAuthorization` — `src/middleware/authorization.ts:88` — verifies JWT,
   enforces `session_version`, MFA gate, RBAC (`requireRole`, `requirePermission`
   at lines 255/259), logs audit event
2. `withRateLimit` — `src/lib/rate-limit.ts:382` — Redis-backed Lua INCR+PEXPIRE
   (user-scoped for authed routes, IP-scoped for public)
3. `assertCsrf` — `src/lib/csrf.ts` — origin/host check on mutating verbs
4. `validateBody` — `src/lib/validate-body.ts` — single streamed body read, Zod
   schema validation (1 MB default, 25 MB for uploads)
5. `handleApiError` — `src/lib/api-error-handler.ts:80` — normalizes all errors
   into the canonical `{ error: { code, message, details } }` shape
6. `logRequest` / `getRequestId` — `src/lib/log.ts`

### `src/server/http/mutation-guard.ts` (the mutating-verb guard)
```
withAuthorization → withRateLimit → assertCsrf → handler
```
Exports: `withMutationGuard` (line 42), `withRateLimitByUser` (line 125),
`withAdminMutation` (line 166), `withMessMutation` (line 182).
Fixes audit issues #1 (CSRF) and #39 (chain-order drift).

### Example route — `src/app/api/gates/route.ts`
```ts
import { withApiChain } from "@/lib/api-chain";
import { withMutationGuard } from "@/server/http/mutation-guard";
// GET = withApiChain(handleGet, { route: "gates", auth: "user" })
// POST = withMutationGuard(handlePost, { ... })
```

## 3. Cron & external job auth

`src/server/http/cron-auth.ts` — `requireCronAuth(req)`:
- Constant-time `timingSafeEqual` check against `CRON_SECRET` env var
- Reads `x-cron-secret` header or `Authorization: Bearer` token
- Used by all `/api/cron/*` routes (e.g. `face-time-reconcile`, `silence-ticker`)
- Worker jobs in `worker/jobs/` run in-process and don't need this guard

## 4. JWT + Passkeys

### JWT — `src/lib/auth-token.ts`
- Uses **`jose`** (`SignJWT`, `jwtVerify`) — lines 1
- Key ring: `AUTH_JWT_SECRETS=kid1:secret1,kid2:secret2` format
  - First key = current signing key; remaining = rotation grace period
  - Minimum 32-char secret enforced at line 56
- Node-only crypto guarded for edge-runtime import safety (lines 9–28)
- `randomUUID` + `createHash` polyfilled via `crypto.randomUUID()` in edge

### Passkeys — `src/lib/webauthn.ts` + `src/app/api/auth/passkeys/*`
- Uses **SimpleWebAuthn v13** (installed in `package.json`)
- 4 routes: `register/options`, `register/verify`, `authenticate/options`, `authenticate/verify`
- Challenge stored in httpOnly cookie (≤5 min), never localStorage
- `assertProductionWebAuthnConfig()` — enforces `https:` origin in production
  (line 26), lazy check so CI/local builds don't abort
- TOTP fallback available via same passkey routes

## 5. Postgres / Redis / S3

### Postgres — `src/lib/postgres.ts`
- `pg` Pool with `max: 20`, `idleTimeoutMillis: 30000`, `statement_timeout: 30000`
- Default DSN: `postgres://postgres:postgres@127.0.0.1:5432/gate_monitor`
- `withTransaction` (line 219) — serializable transaction wrapper
- Separate `telegramPoolInstance` for the Telegram bot's isolated DB
- `src/lib/db.ts` — re-exports `query`, `withTransaction`, `getPostgresPool`
  plus Supabase client helpers (`getDbClient`, `mPerson`, `mStu`, `findPass`)

### Redis — `src/lib/rate-limit.ts`
- `redis` (ioredis-compatible) client, lazy singleton
- `REDIS_URL` env var (default `redis://localhost:6379`)
- Lua script: atomic `INCR + PEXPIRE` in one round-trip (no leak window)
- `withRateLimit` (line 382) wraps any handler with per-user or per-IP bucket

### S3 — `src/lib/s3-storage.ts` + `src/lib/attachment-storage.ts`
- `isS3Configured()` / `s3PutObject()` / `s3GetObject()` — `@aws-sdk/client-s3`
- `attachment-storage.ts:51` — falls back to local disk if S3 not configured
  (same key generated for both S3 key and on-disk path, line 121)
- `worker/lib/s3-offsite.js` — offsite backup target

## 6. Transactional Outbox

`src/lib/kernel/outbox.ts` — `withOutboxTransaction(fn, outboxEvent?, deadlineWatch?, auditEntry?)`

Single ACID commit containing:
1. Domain mutation (`fn(tx)`)
2. `INSERT INTO public.domain_outbox (tenant_id, event_type, scope_filter, payload, status)` with `status='PENDING'`
3. `INSERT INTO public.deadline_watches (tenant_id, watch_type, entity_id, assigned_role, due_at, status, policy_version_id)` with `status='OPEN'`
4. `INSERT INTO public.audit_trail (...)` — full audit snapshot

Consumed by `worker/jobs/outbox_relay.js` and `worker/jobs/autopilot_outbox_relay.js`
via `claimOutboxBatch` (exported from `src/lib/kernel/outbox.ts`).

Callers: `src/lib/permission-forward.ts`, `src/lib/presence/reconciliation-engine.ts`,
`src/lib/presence/silence-ticker.ts`, `src/lib/presence/gate-punch-processor.ts`,
and many `src/app/api/*` routes (see `grep 'outbox' src/app/api` — 20+ routes).

`src/workers/outbox-relay.ts` — in-process relay (server-side ECA drain):
```ts
import { claimOutboxBatch } from "@/lib/kernel/outbox";
```

## 7. SSE Gate Stream

`src/app/api/gate/stream/route.ts` — `GET /api/gate/stream`
- `export const dynamic = "force-dynamic"` (line 29)
- `export const maxDuration = 3600` (line 37) — 1 hour cap
- `export const GET = withAuthorization(handleGet, ...)` (line 315)
- Every event carries a monotonic `id:` line (module-scoped ring buffer)
- Reconnect: client sends `Last-Event-ID`; server replays from
  `src/lib/sse-ring-buffer.ts` (`recordSseEvent` line 43, `replaySince` line 61,
  `highestSseId` line 75)
- `src/lib/sse-registry.ts` — per-key stream registry with capacity limit
  (`registerSse` line 32, `unregisterSse` line 49, `SseCapacityError` line 20)
- Fresh connection (no `Last-Event-ID`) receives `resubscribe` payload with
  current highest id for snapshot reconciliation

Other SSE endpoints:
- `src/app/api/admin/alerts/stream/route.ts`
- `src/app/api/admin/lockdown/stream/route.ts`
- `src/app/api/admin/analytics/live/route.ts`
- `src/app/api/occupancy/stream/route.ts`
- `src/app/api/notifications/stream/route.ts`
- `src/app/api/chat/groups/[groupId]/stream/route.ts`

## 8. Scan Record Flow (canonical service path)

`src/server/services/scan/record.ts` — the core gate-scan pipeline:
```
route handler
  → withApiChain (auth + rate-limit + CSRF)
  → withSameDirectionGuard (src/server/services/scan/same-direction-guard.ts)
  → assertOperatorGateMatch (src/server/policy/gate-access.ts)
  → checkGateSchedule (src/server/policy/gate-schedule.ts)
  → matchActiveLockdown / assertNotLockedOut (src/server/policy/lockdown.ts)
  → findGateById (src/server/repositories/gates/findById.ts)
  → findOccupancyByUserId (src/server/repositories/occupancy/findByUserId.ts)
  → createScan (src/server/repositories/scans/create.ts)
  → auditWrite (src/server/services/audit/write.ts)
  → dispatchAutonomousEvent (worker/autonomous-orchestrator.js)
  → SSE broadcast (src/lib/sse-ring-buffer.ts)
```

## 9. Worker (Node.js background jobs)

`worker/index.mjs` — entrypoint, runs `npm run worker`
- `worker/jobs/` — 40+ jobs: `outbox_relay.js`, `shift_auto_close.js`,
  `mess_secret_rotate.js`, `deadline_sweep.js`, `presence_reconcile.js`,
  `retention_cold_archive.js`, `backfill_invariants.js`, `infra_forecaster.js`,
  `sos_escalate.js`, `attendance_sub_threshold.js`, `refresh_ueba_baseline.js`,
  `audit_log_rotation.js`, `cleanup_movement_logs.js`, `leaderboard_refresh.js`, etc.
- `worker/ops-agent.mjs` — AI ops agent loop
- `worker/autonomous-orchestrator.js` — autonomous event dispatch
- `worker/webhooks/falco_receiver.js` — Falco (runtime security) webhook receiver
- `worker/lib/sms-provider.js` — SMS abstraction
- `worker/lib/s3-offsite.js` — offsite S3 backup

## 10. Rust Scanner Engine

`rust/` (29,756 files including target/) — WASM scanner module.
- `src/lib/integration/server.ts` — `rustProxyEnabled`, `rustUrl` — routes
  scanner calls to the Rust binary when enabled via env var.

## 11. Layering Enforcement

`scripts/verify-layering.js` — `npm run verify:phase2`:
- Ensures no `repositories` import from `services` or `policy`
- Ensures no `policy` import from `services` or `repositories`
- Ensures `http` is the only layer that imports from all others

`scripts/check-admin-independence.sh`, `check-operator-independence.sh`,
`check-principal-independence.sh` — verify each role's data access is scoped.

## 12. Feature Flags / Demo Gating

- `src/lib/analytics-flags.ts` — `MOCK_ANALYTICS` flag
  - Enabled in dev unless `ENABLE_MOCK_ANALYTICS=false`
  - Disabled in production unless `ENABLE_MOCK_ANALYTICS=true`
  - Gate: `process.env.ENABLE_MOCK_ANALYTICS === "true" ||
           process.env.NEXT_PUBLIC_MOCK_ANALYTICS === "true" ||
           (process.env.NODE_ENV !== "production" &&
            process.env.ENABLE_MOCK_ANALYTICS !== "false")`
- `scripts/check-no-mock-in-prod.sh` — CI gate: fails build if mock data
  reaches production code paths
- No global `featureFlags` module found; gating is per-env-var

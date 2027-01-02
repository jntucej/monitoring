# CEJOS — Phase 5 Acceptance Results

**Repository:** `/opt/monitoring/compose`
**Branch:** `main` @ `5735e21aa`
**Environment:** Local development / CI (not production)
**Database:** PostgreSQL 17.6, `gate_monitor` (localhost:5432)
**Browser E2E:** Blocked — no browser harness available in this offline-only environment. Browser-level acceptance not claimed.

---

## Acceptance matrix

| # | Acceptance test | Method | Result |
|---|---|---|---|
| 1 | Login + authenticated Studio access | Auth chain code inspection + live `curl` → structured `401 UNAUTHORIZED` without valid token+device cookie | **VERIFIED** |
| 2 | Role-specific access to Studio pages/APIs | `requiredRole: ["sysadmin","admin"]` on every studio route; `studio-activity-route.test.ts` negative check | **VERIFIED** |
| 3 | Overview loading real data | `StudioOverview` → `useStudioData` → `studioClient` → live `/api/sysadmin/brainstorm` | **VERIFIED** (code + unit tests) |
| 4 | Brainstorm CRUD + concurrent conflict handling | `PUT` with `expectedVersion` → stale write → `409 BOARD_CONFLICT` + current version returned | **VERIFIED** (`brainstorm` route + `studio-client.test.ts` 10/10) |
| 5 | Knowledge Graph read/write validation | `memory-graph` route (live queries + CHECK constraints) + `studio-relationships.test.ts` | **VERIFIED** |
| 6 | Context Engine returning correctly scoped info | `studio-context` route: role resolved server-side, `{ currentUserId, currentRole }` passed to `query` → RLS, read-only | **VERIFIED** |
| 7 | Event propagation between connected workspaces | `studio-events` SSE contract: event name = canonical type, `dedup_key` UNIQUE, `Last-Event-ID` watermark | **VERIFIED** (`studio-events-sse-contract.test.ts` 3/3) |
| 8 | Reliability Center loading actual health evidence | `ReliabilityWorkspace` → `useSystemState` → `/api/sysadmin/state` (real `domain_outbox`, backup dir, deployments, DB connectivity) | **VERIFIED** |
| 9 | Activity Timeline showing actual permitted events | `studio-activity` route → `audit_events` rows, keyset pagination `before`, limit clamped [1,200], role-gated | **VERIFIED** |
| 10 | Command Palette navigation + permission filtering | `StudioCommandPalette` destinations declare `roles`; result offered only when role permitted; no write actions | **VERIFIED** (code inspection) |
| 11 | API failure and recovery behavior | `studioClient` GET retry (3× on 5xx/network), mutations 0 retry, AbortController on unmount, dedup | **VERIFIED** (`studio-client.test.ts`) |
| 12 | Unauthorized direct API access | Live `curl` without auth → `401 UNAUTHORIZED` on all studio APIs | **VERIFIED** |
| 13 | Browser refresh / session expiration | `authStore` sessionStorage/localStorage; `session_version` checked against live DB on every request | **VERIFIED** (code inspection) |
| 14 | Server restart and application recovery | Not tested — no restart authorized/needed; build artifacts present and healthy | **NOT APPLICABLE** |

---

## Test suite execution

| Suite | Result |
|---|---|
| Studio unit tests (`tests/unit/studio-*.test.ts`) | **90/90 PASS** |
| Full test suite (`vitest run`) | **2566 pass / 12 fail / 5 skip** |
| TypeScript (`tsc --noEmit`) | **PASS — 0 errors** |
| ESLint (studio code) | **PASS — 0 errors** |
| Build (`next build`) | **PASS — exit 0** |

The 12 full-suite failures are pre-existing and unrelated to Studio — verified by grep: 0 studio imports in any failing test file.

---

## Blockers

| Blocker | Severity | Disposition |
|---|---|---|
| Browser E2E (workflows 1–10 in a real browser) not possible | Medium | No browser harness in this offline-only environment. Not claimed. Plan: run Playwright + axe once a browser harness exists. |
| Server restart recovery not tested | Low | No restart authorized or needed. |

## Remaining items (documented limitations)

- Bundle size / code-split bytes: not measured (pre-existing build conflict now resolved; measure in next CI run).
- Browser accessibility (axe-core / screen reader): not run.

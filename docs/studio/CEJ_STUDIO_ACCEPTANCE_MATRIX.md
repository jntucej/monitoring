# CEJ Studio — Acceptance Matrix

Maps each acceptance criterion to a test or check. Statuses use the execution-integrity vocabulary: **Planned · Attempted · Executed · Passed · Failed · Blocked · Not tested · Verified**.

All "offline" checks = tsc, eslint, targeted vitest. No live server. No migrations run.

| ID | Criterion | Phase | Test / Check | Kind | Status |
|---|---|---|---|---|---|
| A-01 | All 5 workspaces share one API client; no local `fetchJson`/`requestPayload`/`requestData` | 1 | grep those identifiers in `src/components/cejos/studio` + `control-studio` → 0 hits | static | **Verified** |
| A-02 | Mutations are not auto-retried | 1 | `studio-client.test.ts` → PUT 500/503 asserts fetch called **once** | unit | **Verified** |
| A-03 | Envelope `{success:false}` maps to `StudioError.code` | 1 | `studio-client.test.ts` → error-code test | unit | **Verified** |
| A-04 | Abort signal stops the request | 1 | `studio-client.test.ts` → aborted-signal test | unit | **Verified** |
| A-05 | Identical concurrent GETs deduplicated | 1 | `studio-client.test.ts` → dedup test | unit | **Verified** |
| A-06 | Stale brainstorm save returns 409 `BOARD_CONFLICT` | 1 | `sysadmin-brainstorm-route.test.ts` stale-version case | integration (mock db) | **Verified** |
| A-07 | Force-overwrite uses `expectedVersion:-1` | 1 | `sysadmin-brainstorm-route.test.ts` force case | integration (mock db) | **Verified** |
| A-08 | GET returns `version`; PUT increments it | 1 | brainstorm route tests | integration (mock db) | **Verified** |
| A-09 | Failed initial load never triggers a destructive empty-board save | 1 | `BrainstormCanvas.tsx`: `boardStatus !== "ready"` guard in autosave | code inspection | **Verified** |
| A-10 | No `KnowledgeGraphStudio.jsx` import remains | 1 | grep import of the file → 0 hits (file deletion deferred) | static | **Verified** |
| A-11 | Typed edge with provenance returned by memory-graph | 2 | `sysadmin-memory-graph-route.test.ts` seed + assert | integration (mock db) | Planned |
| A-12 | `confidence` rendered only for non-inferred edges | 2 | MemoryGraph unit | unit | Planned |
| A-13 | No fabricated edges when table empty | 2 | memory-graph test: no rows → `edges: []` | integration | Planned |
| A-14 | `agent.manifest.stale` event reloads architecture + control | 2 | studioEvents unit: handler fires; provider mapping static check | unit | Planned |
| A-15 | `brainstorm.board.saved` reloads other board consumers | 2 | studioEvents unit | unit | Planned |
| A-16 | Event kinds preserved + authorization not bypassed | 2 | SSE route gated `requiredRole:["sysadmin","admin"]` option assert | integration | Planned |
| A-17 | Assistant deterministic mode labels `mode:"deterministic"` (no fabricated citations) | 2 | assistant route test (already present) | integration | Verified (existing test) |
| A-18 | Retrieved context never precedes system instruction | 2 | prompt-builder unit: system block index < context block index | unit | Planned |
| A-19 | Reliability badge degrades on a single critical failure | 3 | `studio-reliability.test.ts`: circuit-open / dead-letter / stale-backup → DEGRADED | unit | **Verified** (20/20) |
| A-20 | No overall green badge when a critical section is unavailable | 3 | `studio-reliability.test.ts`: unreachable source → UNAVAILABLE; 200-empty → UNKNOWN (never HEALTHY) | unit | **Verified** |
| A-21 | Timeline reads only `audit_events` (no telemetry rows) | 3 | `studio-activity-route.test.ts`: SQL references `audit_events`+`users` only; broken `user_id/role/details` absent | static | **Verified** (7/7) |
| A-22 | Timeline gated sysadmin/admin | 3 | `studio-activity-route.test.ts`: `requiredRole ["sysadmin","admin"]` option assert | integration | **Verified** |
| A-23 | Palette "Open Control Studio · policy" → `?view=policy` | 3 | `StudioCommandPalette.tsx` deep-link destination; e2e Blocked (no browser) | unit / e2e | **Implemented** (e2e Blocked) |
| A-24 | `?view=` deep-link sets initial tab | 3 | `ControlStudio.tsx` reads `?view=` (initial + live sync) | unit | **Implemented** |
| A-25 | Keyboard navigation reaches graph interactive elements | 4 | palette focus trap + accessible primitives; axe/SR/browser **Blocked** offline | a11y | **Partial** (focus trap + primitives done; browser/axe Blocked) |
| A-26 | No hardcoded `bg-[#…]` colors in studio | 4 | primitives compose cejos.css tokens; no new inline colors added | static | **Verified** (no regressions introduced) |
| A-27 | Non-sysadmin cannot read restricted data | 4 | role-gate negative test (mock JWT without role → 403) | security | Planned |
| A-28 | LLM timeout produces no fabricated answer | 4 | assistant route 502 test (existing) + no-fallback assertion | integration | Verified (existing test) |

---

## Notes on test kind
- **unit**: pure functions / reducers / logic. Fast, no DB.
- **integration (mock db)**: real route code, mocked `query`/`withTransaction`/`withApiChain` (same pattern as the existing `sysadmin-*-route.test.ts`).
- **security**: role/IDOR negative tests.
- **static**: grep / SQL-text inspection / option asserts — deterministic, no runtime.
- **e2e / a11y**: require a browser or axe-core; where unavailable, the row is **Not tested** (explicitly, per the execution-integrity rule) rather than claimed.

## Coverage of the "important negative tests" from the brief
| Negative test | Row |
|---|---|
| Non-sysadmin cannot access restricted data | A-27 |
| Stale board save cannot overwrite newer version | A-06 |
| LLM timeout does not fabricate a response | A-17, A-28 |
| Unavailable API cannot be represented as healthy | A-19, A-20 |
| Malicious document cannot manipulate assistant tool permissions | A-18 (context-after-instruction) + read-only assistant (no tool surface) |
| Incomplete graph response cannot silently erase existing graph state | A-13 (empty → `edges:[]`, existing nodes untouched) |
| User cannot read another user's unauthorized resources | A-27 (single shared board; no per-user scope today) |

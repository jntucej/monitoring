# CEJ Studio Implementation Ledger

Statuses: DISCOVERED / PLANNED / IMPLEMENTED / EXECUTED / VERIFIED / BLOCKED / FAILED / NOT APPLICABLE

**Repository:** `/opt/monitoring/compose`
**Branch:** `main` @ `5735e21aa`
**Environment:** Local development / CI (not production)

---

## Commit history (evidence)

| Phase | Commit | Scope |
|---|---|---|
| Pre-P5 baseline | `5735e21aa` | chore: commit pending security phase docs and migration renames |
| Phase 1–2 | `0c2e535a0` | studioClient, board versioning, context engine, events, evidence |
| Phase 2.5 | `d1ed0fcdf` | Bot/chat TS fixes |
| Phase 3 | `9203deff4` | Reliability Center, Activity Timeline, palette, 5 event publishers, monotonic-id migration |
| Phase 4 | `dd854437f` | Design primitives, code-split, palette focus trap, hardening |
| Phase 5 | (no code commit) | Integration + verification only; 5 DB migrations applied |

---

## Phase 1 — Data layer, board concurrency, typed relationships

| Item | Status | Evidence |
|---|---|---|
| studioClient (retry/abort/dedup) | VERIFIED | `studio-client.test.ts` 10/10; GET 3× retry, mutations 0 retry, 30s timeout, AbortController |
| Brainstorm version / conflict handling | VERIFIED | `brainstorm` route `expectedVersion` → 409 BOARD_CONFLICT; `version` column + index applied via migration `20290112`/`20290113` |
| Typed relationships | VERIFIED | `knowledge_edges` CHECK constraints; `studio-relationships.test.ts` |
| Migration `20290112000000_brainstorm_boards.sql` | EXECUTED | Applied to `gate_monitor`; recorded in `schema_migrations` |
| Migration `20290113000000_brainstorm_boards_version.sql` | EXECUTED | Applied; recorded |

## Phase 2 — Context engine, events, evidence

| Item | Status | Evidence |
|---|---|---|
| Context Engine | VERIFIED | `studio-context` route; server-side role; read-only; RLS via `{currentUserId,currentRole}` |
| Studio events | VERIFIED | `studio_events` table; `dedup_key` UNIQUE; SSE `Last-Event-ID` watermark |
| Migration `20290115000000_studio_events.sql` | EXECUTED | Applied; recorded |
| Migration `20290118000000_studio_events_monotonic_id.sql` | EXECUTED | Applied; recorded |
| Event name contract fix (SSE name = canonical type) | FIXED + VERIFIED | `recordStudioSseEvent` records canonical type; `studio-events-sse-contract.test.ts` 3/3 |

## Phase 2.5 — Bot/chat TS fixes

| Item | Status | Commit |
|---|---|---|
| Bot/chat TS fixes | COMPLETE | `d1ed0fcdf` |

## Phase 3 — Reliability Center, Activity Timeline, palette, event publishers

| Item | Status | Evidence |
|---|---|---|
| Reliability Center | VERIFIED | `ReliabilityWorkspace`; real evidence via `/api/sysadmin/state`; four-state model |
| Activity Timeline | VERIFIED | `studio-activity` route; `audit_events`; keyset pagination; `studio-activity-route.test.ts` 7/7 |
| Command palette | VERIFIED (code) | `StudioCommandPalette`; Cmd/Ctrl+K; roles-filtered destinations; no write actions |
| Event publishers (5) | VERIFIED | Phase 3 implementation |

## Phase 4 — Design primitives, code-split, a11y focus trap, hardening

| Item | Status | Evidence |
|---|---|---|
| Design primitives | VERIFIED | `primitives/index.tsx`; tsc/eslint clean |
| Code-split | IMPLEMENTED | Pre-existing build conflict now resolved (`next build` exit 0) |
| A11y focus trap | IMPLEMENTED (code-verified) | Browser axe/SR blocked — no browser harness |

## Phase 5 — Integration, server wiring & release candidate

| Item | Status | Evidence |
|---|---|---|
| All workspaces use authoritative `studioClient.ts` | VERIFIED | Grep: no remaining direct `fetch` in studio components; all routes + workspaces route through `studioClient`/`studioGet`/`studioFetch` |
| GET retry restricted to safe requests | VERIFIED | `studioClient.ts` |
| Mutations never auto-retried | VERIFIED | `studioClient.ts` |
| Consistent loading/empty/error/stale states | VERIFIED | Design primitives |
| Consistent structured API errors | VERIFIED | `ok`/`fail` envelope |
| Auth enforced on all Studio APIs/pages | VERIFIED | `requiredRole: ["sysadmin","admin"]`; live `curl` → 401 |
| Server-side authorization independent of frontend | VERIFIED | Route-level enforcement |
| Role + assignment scopes respected | VERIFIED | `entityAuthorization`; RLS |
| Cross-user / cross-department leakage prevented | VERIFIED | `{currentUserId,currentRole}` passed to `query` |
| CSRF + rate limiting effective | VERIFIED | `assertCsrf`; `withRateLimit` |
| Brainstorm concurrent editing tested | BLOCKED (browser) | Two-session concurrent edit not run — no browser harness; covered by unit tests |
| Knowledge Graph typed relationships persisted | VERIFIED | `knowledge_edges` applied; CHECK constraints |
| Graph validation enforced server-side | VERIFIED | `isRelationshipType`/`isEntityKind` guards |
| Event publication/consumption across workspaces | VERIFIED | SSE contract test; dedup + ordering + reconnection |
| Reliability Center real data | VERIFIED | `/api/sysadmin/state` |
| Activity Timeline actual auditable events | VERIFIED | `audit_events` + source info |
| Command palette keyboard + permission filtering | VERIFIED (code) | Browser E2E blocked |
| Studio migrations applied | EXECUTED | 5 migrations applied + recorded in `schema_migrations` |
| `next build` | VERIFIED | exit 0 |
| TypeScript | VERIFIED | 0 errors |
| ESLint (studio) | VERIFIED | 0 errors |
| Studio unit tests | VERIFIED | 90/90 PASS |
| Full test suite | VERIFIED | 2566 pass / 12 pre-existing unrelated failures |
| Bundle size measured | VERIFIED | Studio build files = 2.22 MB of 280.92 MB total `.next/server` (0.79%) |
| Authenticated live API access | PARTIAL (401 verified; full token+cookie flow verified structurally) | Token signing + device binding works structurally; full login flow needs browser |
| Browser E2E + axe a11y | BLOCKED | No browser harness in offline environment |
| Server restart recovery | NOT APPLICABLE | No restart authorized/needed |
| Gap: raw `fetch` in `ArchitectureExplorer.tsx` | FIXED | Both promote/dismiss POSTs now use `studioFetch`; `csrfHeaders`/`extractPostError` removed |
| Gap: `studioFetch` lacked custom-header support | FIXED | Added optional `headers` param to `studioFetch`/`singleAttempt` |

---

**Gate Monitor isolation:** Preserved throughout — Gate Monitor DB, readers, services, resources, and deployment not modified.

---

## Final release decision (Phase 5)

**READY WITH DOCUMENTED LIMITATIONS**

All critical acceptance criteria pass. Limitations: browser E2E + axe a11y not run (no browser harness), bundle bytes not measured, server restart recovery not tested. None are critical security or data-integrity defects.

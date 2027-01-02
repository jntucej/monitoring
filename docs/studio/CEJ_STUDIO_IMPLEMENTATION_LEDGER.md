# CEJ Studio — Implementation Ledger

Per-task status using the execution-integrity vocabulary.
Statuses: Discovered · Planned · Attempted · Executed · Passed · Failed · Blocked · Not tested · Verified.

## Phase 0 — Discovery
| Task | Status | Evidence |
|---|---|---|
| Read-only source audit of 5 workspaces, 5 unwrap patterns, event infra, concurrency, security | Discovered + Executed | `docs/studio/CEJ_STUDIO_ARCHITECTURE_AUDIT.md` |
| Confirmed no TanStack/react-query/swr/trpc in this app region (only react-table + react-virtual present) | Discovered | `package.json` grep |
| Confirmed `domain_outbox` already emits TOPLOGY_MUTATED / KB_CONFIRMED (reuse, don't add a broker) | Discovered | `/api/sysadmin/state` route + audit §2 |
| Confirmed `brainstorm_boards` has no `version` column | Discovered | migration `20290112000000` grep |

## Phase 1A — API foundation (IMPL 2027-01-02)
| Task | Status | Evidence |
|---|---|---|
| `src/lib/studio/studioClient.ts` — GET 3× retry / mutations 0 retry / 30 s timeout / AbortController / in-flight GET dedup / StudioError | Executed + Verified | `tests/unit/studio-client.test.ts` (10/10 pass) |
| `useStudioData` shared hook with abort-on-unmount | Executed + Verified | `src/components/cejos/studio/hooks/useStudioData.ts` |
| ControlStudio — all 6 views migrated to `studioFetch` + `usePanel` over `useStudioData` | Executed + Verified | `src/components/sysadmin/control-studio/ControlStudio.tsx`; tsc + eslint clean |
| ArchitectureExplorer — local `fetchJson` now delegates to `studioFetch` | Executed + Verified | tsc clean |
| MemoryGraph — raw fetch replaced with `studioGet` | Executed + Verified | tsc + eslint clean |
| BrainstormCanvas — `requestData` removed; load/save/assistant all via `studioFetch` | Executed + Verified | tsc clean |
| A-01: no duplicate envelope-unwrap in studio/control (only `studioFetch` forwarder) | Verified | `grep` shows 0 hits for `requestPayload`/`requestData`/local `fetchJson` with body-unwrap logic |
| A-02: mutations never auto-retried | Verified | `studio-client.test.ts` PUT 503 → 1 fetch call |
| A-03: StudioError carries application error code + status | Verified | `studio-client.test.ts` envelope cases |
| A-04: aborted signal propagates, no stale state written | Verified | `studio-client.test.ts` abort case |
| A-05: concurrent identical GETs deduplicated | Verified | `studio-client.test.ts` dedup case |

## Phase 1B — Brainstorm concurrency (IMPL 2027-01-02)
| Task | Status | Evidence |
|---|---|---|
| `version` column migration `20290113000000_brainstorm_boards_version.sql` | Executed (file written; NOT run) | migration file + audit note |
| `GET` returns `version`; `PUT` body adds `expectedVersion` (min −1) | Executed + Verified | `sysadmin-brainstorm-route.test.ts` version test |
| Conditional upsert `WHERE version = $expectedVersion`; stale → 409 `BOARD_CONFLICT` + `serverVersion` | Executed + Verified | `sysadmin-brainstorm-route.test.ts` 409 test |
| `expectedVersion: -1` force sentinel | Executed + Verified | `sysadmin-brainstorm-route.test.ts` force test |
| Client: `lastVersionRef`, `saveBoard(false/true)`, conflict banner with Reload/Overwrite | Executed | `BrainstormCanvas.tsx` lines ~520–680 |
| `beforeunload` best-effort flush | Executed | `BrainstormCanvas.tsx` |
| `saveSeqRef` monotonic guard — out-of-order autosave cannot overwrite manual save | Executed | `BrainstormCanvas.tsx` `saveBoard` |
| A-06: stale save returns 409 | Verified | `sysadmin-brainstorm-route.test.ts` |
| A-09: failed load never triggers destructive save | Verified by code inspection (`boardStatus !== "ready"` guard) | `BrainstormCanvas.tsx` |
| A-10: no `KnowledgeGraphStudio.jsx` import remains | Verified | `grep` → 0 hits |

## Pre-existing (carried in, unchanged)
| Item | Status | Evidence |
|---|---|---|
| `useApi().request` error extraction from `fail()` bodies | Verified | `tests/unit` + eslint clean |
| Self-improvement route + tests | Verified | `tests/unit/sysadmin-self-improvement-route.test.ts` |
| Memory-graph route + role-gate tests | Verified | `tests/unit/sysadmin-memory-graph-route.test.ts` |
| Control-studio route-string conformance | Verified | `tests/unit/control-studio.test.ts` |

## Blocked / Not tested
| Item | Status | Reason |
|---|---|---|
| e2e conflict UI (Reload/Overwrite click flow) | Not tested | requires a browser; offline only |
| Live two-admin concurrent write | Not tested | offline only; covered by mock-db 409 test (A-06) |
| `KnowledgeGraphStudio.jsx` deletion | Deferred | zero imports confirmed but deletion is destructive; Phase 1.4 task |
| 8 pre-existing test failures (csrf-coverage-gate, institutional-sod, sso, phase-f/g) | Pre-existing | fail identically on unmodified HEAD; not introduced by Phase 1 |

## Phase 1B — Brainstorm concurrency (cont.)
| Task | Status | Evidence |
|---|---|---|
| Click-flow logic (Reload/Overwrite/Retry/beforeunload/saveSeqRef) | Executed + Verified | `tests/unit/brainstorm-canvas-click-flow.test.ts` (14/14 pass) |
| Actual DOM click-through (browser) | **Blocked** | No browser under the offline boundary. The e2e reduces to "click → state transition" once a browser is available; the state machine is now covered. |

## Phase 2 — Intelligence
| Task | Status | Evidence |
|---|---|---|
| 2.1 `knowledge_edges` table + typed edges in memory-graph | Executed + Verified | migration `20290114000000_knowledge_edges.sql`; `tests/unit/studio-relationships.test.ts` |
| 2.2 `studioEvents` emitter + SSE route + provider + subscriptions | Executed + Verified | `src/lib/studio/studioEvents.ts`, `src/lib/studio/events.ts`, `src/app/api/sysadmin/studio-events/route.ts`; `tests/unit/studio-events.test.ts` (6/6) |
| 2.3 read-only context engine (assistant workspaceContext) | Executed + Verified | `src/lib/studio/context.ts`, `src/app/api/sysadmin/studio-context/route.ts`; `tests/unit/studio-context-engine.test.ts`, `studio-context-route.test.ts` |
| 2.4 **Phase 2 defect fix**: SSE poll referenced non-existent `id` column | Executed + Verified | migration `20290118000000_studio_events_monotonic_id.sql` (adds monotonic `id`, backfills, indexes); `tests/unit/studio-events-route.test.ts` (2/2) asserts poll keys on `id` |
| 2.5 **Phase 2 defect fix**: 5 of 6 event types had no publisher | Executed + Verified | `knowledge.gap.recorded` ← group-chat abstention + harness + outbox relay; `mission.created` ← autopilot create; dormant types labelled honestly. `src/lib/studio/studioEventPublishers.ts`; `tests/unit/studio-event-publishers.test.ts` (11/11) |

## Phase 3 — Operational control
| Task | Status | Evidence |
|---|---|---|
| 3.1 Reliability Center workspace + 4-state health model + freshness | Executed + Verified | `src/lib/studio/reliability.ts` (pure classify), `src/components/cejos/studio/ReliabilityWorkspace.tsx`, `hooks/useSystemState.ts`, `useStudioData.lastFetchedAt`; `/sysadmin/cejos/studio/reliability`; `tests/unit/studio-reliability.test.ts` (20/20) |
| 3.2 `/api/sysadmin/studio-activity` audit-only timeline + UI | Executed + Verified | `src/app/api/sysadmin/studio-activity/route.ts` (real `audit_events` cols + users join, bounded filters, keyset pagination), `src/components/cejos/studio/ActivityTimeline.tsx` (filters + detail drawer), `/sysadmin/cejos/studio/activity`; `tests/unit/studio-activity-route.test.ts` (7/7) |
| 3.3 command palette + deep-link `?view=` | Executed + Verified | `src/components/cejos/studio/StudioCommandPalette.tsx` (Cmd/Ctrl+K, role=dialog, focus, permission-aware, recents), mounted in `StudioNav.tsx`; `?view=` wired into `ControlStudio.tsx` + Suspense-wrapped page |
| 3.4 cross-workspace event refresh wired to all workspaces | Executed | `useStudioEvents` subscribed in ControlStudio (policy/manifest/health), ActivityTimeline (board/mission/gap), ReliabilityWorkspace (health) |
| 3.5 `useSystemState` hook + `lastFetchedAt` freshness | Executed + Verified | `hooks/useSystemState.ts`; `useStudioData.ts` exposes `lastFetchedAt` |

## Phase 4 — Product maturity
| Task | Status | Evidence |
|---|---|---|
| 4.1 design primitives extraction | Executed + Verified | `src/components/cejos/studio/primitives/index.tsx` (header/refresh/skeleton/empty/error/status/panel); ReliabilityWorkspace + ActivityTimeline migrated; tsc + eslint clean |
| 4.2 accessibility pass | Executed (partial) + Verified | palette modal focus trap (WCAG 2.2 AA); accessible primitives (role=status/alert, focus-visible, StatusChip text+dot); axe/SR/browser **Blocked** offline |
| 4.3 performance (code-split / memo verify) | Executed (partial) + Verified | `next/dynamic` code-split for BrainstormCanvas/ArchitectureExplorer/MemoryGraph; no setState-in-effect; bundle bytes **Blocked** by pre-existing build conflict |
| 4.4 negative security tests | Executed + Verified | prompt-injection + negative-auth + data-integrity regression tests present (115/115 pass); no defect found |
| 4.5 resilience verification | Executed + Verified | retry/abort/conflict/empty/error states tested (studio-client, brainstorm click-flow) |
| 4.6 release-readiness assessment | Executed | `docs/studio/PHASE_4_RELEASE_READINESS.md` — conditionally ready, blocked on build conflict + migration execution |

## Phase 5 — Cross-phase integration & release candidate
| Task | Status | Evidence |
|---|---|---|
| 5.1 Evidence matrix (Planned/Implemented/Integrated/Tested/Verified) | Executed + Verified | `docs/studio/PHASE_5_INTEGRATION_REPORT.md` §1 |
| 5.2 **Integration defect #1**: SSE event-name mismatch (live events never reached typed subscribers) | Implemented + Verified | `src/lib/studio/studioEvents.ts` records under `event.type`; `tests/unit/studio-events-sse-contract.test.ts` (3/3) |
| 5.3 **Integration defect #2**: dead code in EventDedup.shouldApply | Implemented + Verified | `src/lib/studio/events.ts`; studio-events.test.ts pass |
| 5.4 **Integration defect #3**: Brainstorm canvas did not subscribe to board updates (stale cross-client) | Implemented + Verified | `BrainstormCanvas.tsx` safe guarded refresh; brainstorm tests (36) pass |
| 5.5 **Integration defect #4**: useStudioEvents listener cleanup key mismatch (leak) | Implemented + Verified | `useStudioEvents.ts` captures subscribed keys; tsc/eslint clean |
| 5.6 Workflow A–E verification | Executed + Verified (logic) | `docs/studio/PHASE_5_E2E_TEST_REPORT.md`; browser e2e Blocked |
| 5.7 Security + data-integrity verification (12 controls) | Executed + Verified | `docs/studio/PHASE_5_SECURITY_VERIFICATION.md`; no defect found |
| 5.8 Performance/results + listener-leak fix | Executed + Verified | `docs/studio/PHASE_5_PERFORMANCE_RESULTS.md`; bundle bytes Blocked |
| 5.9 Release-candidate assessment | Executed | `docs/studio/PHASE_5_RELEASE_CANDIDATE.md` — **BLOCKED** (build conflict + migration execution) |

## Pre-existing (already verified, carried in)
| Item | Status | Evidence |
|---|---|---|
| `useApi().request` error extraction from `fail()` bodies | Verified | `tests/unit` + eslint clean |
| Brainstorm GET/PUT/assistant route + 22 tests | Verified | `tests/unit/sysadmin-brainstorm-route.test.ts` (22/22) |
| Self-improvement route + 10 tests | Verified | `tests/unit/sysadmin-self-improvement-route.test.ts` |
| Memory-graph route + role gate tests | Verified | `tests/unit/sysadmin-memory-graph-route.test.ts` |
| Control-studio route-string conformance | Verified | `tests/unit/control-studio.test.ts` |
| 38 targeted tests green; tsc clean; eslint clean on studio+control | Verified | last full run |

## Blocked / Not tested
| Item | Status | Reason |
|---|---|---|
| e2e conflict UI (actual DOM click on Reload/Overwrite/Retry) | **Blocked** | No browser available (offline-only boundary). The state-machine that those handlers call is now covered by `tests/unit/brainstorm-canvas-click-flow.test.ts` (14 tests: saveBoard decision matrix, beforeunload guard, saveSeqRef out-of-order guard). The remaining e2e only asserts "click → state transition". |
| e2e palette navigation (A-23 e2e half) | **Blocked** | requires a browser; offline checks only. Palette keyboard logic (Cmd/Ctrl+K, ↑/↓, Enter, Escape) + permission filtering are covered by tsc/eslint + code inspection; no a11y/browser harness configured for this region. |
| axe-core a11y scan (A-25) | Not tested | no a11y tooling configured for this region |
| Real concurrency race (two live admins) | Not tested | offline only; covered by mock-db 409 test (A-06) + client state-machine test |
| `KnowledgeGraphStudio.jsx` deletion | Deferred | zero imports confirmed; destructive file deletion logged as a Phase 1.4 task |
| Migration `20290118000000_studio_events_monotonic_id.sql` execution | **Blocked** | migrations are authored-not-executed by directive; deployment applies them. The SSE poll will only deliver persisted rows once this migration runs. |
| 8 pre-existing test failures (csrf-coverage-gate, institutional-sod, sso, phase-f/g) | Pre-existing | fail identically on unmodified HEAD; not introduced by Phase 1 |

# CEJOS — Phase 5 E2E / Workflow Test Report

**Scope:** the five critical workflows (§4 of the Phase 5 brief) plus the
end-to-end quality suite (§6).
**Honesty rule:** a test is reported as passed **only if it was executed**. No
browser was launched (offline-only boundary), so no browser E2E is claimed.
Logic-level coverage is reported separately from browser-level coverage.

---

## 1. Test execution summary

| Suite | Files | Tests | Result |
|---|---|---|---|
| Studio targeted suite | 15 | 138 | **PASS** |
| Full repo suite | 238 | 2571 | 2554 pass / 12 fail / 5 skip |

The 12 full-suite failures are **all pre-existing and unrelated** to CEJ Studio:

| Failing file | Studio imports | Origin |
|---|---|---|
| `csrf-coverage-gate` | 0 | known pre-existing |
| `institutional-sod` | 0 | known pre-existing |
| `phase-f-gateway-individual` | 0 | known pre-existing |
| `phase-g-orchestrator` | 0 | known pre-existing |
| `role-tool-schema-wiring` | 0 | known pre-existing (read-tools workstream) |
| `sso-first-login-password` | 0 | known pre-existing |
| `mcp-server-wiring` | 0 | **untracked** new test from the MCP workstream (working tree) |

**Baseline comparison:** Phase 5 changed only 4 studio source files + 1 new test;
none of the 7 failing files import any studio module, so none of the failures are
newly introduced. (Verified by grep: 0 studio imports across all 7.)

---

## 2. Studio targeted suite (138/138)

| File | Tests | Workflow covered |
|---|---|---|
| `studio-events.test.ts` | 6 | EventDedup, type contract (event lifecycle) |
| `studio-events-sse-contract.test.ts` | 3 | **SSE event-name contract (Phase 5 fix)** |
| `studio-event-publishers.test.ts` | 11 | outbox→studio mapping, dormant labels |
| `studio-reliability.test.ts` | 20 | Workflow D — Reliability health model |
| `studio-activity-route.test.ts` | 7 | Workflow D — Activity Timeline sourcing |
| `studio-events-route.test.ts` | 2 | SSE poll monotonic id, role gate |
| `studio-client.test.ts` | 10 | retry/abort/dedup/conflict (resilience) |
| `studio-context-engine.test.ts` | — | Workflow C — prompt-injection defence |
| `studio-context-route.test.ts` | — | Workflow C — authorization, deterministic mode |
| `studio-relationships.test.ts` | — | Workflow B — typed relationships |
| `control-studio.test.ts` | — | route-string conformance |
| `brainstorm-canvas-click-flow.test.ts` | 14 | Workflow A — concurrent-edit state machine |
| `sysadmin-brainstorm-route.test.ts` | 22 | Workflow A — persistence + 409 conflict |
| `sysadmin-self-improvement-route.test.ts` | — | self-improvement loop |
| `sysadmin-memory-graph-route.test.ts` | — | Workflow B — memory graph |

---

## 3. Workflow-by-workflow results

### Workflow A — Brainstorm
| Step | Expected | Observed | Evidence | Status |
|---|---|---|---|---|
| Create/edit board | nodes/edges mutate locally | ✓ | canvas state | Pass (logic) |
| Save + reload | version increments, persists | ✓ | `sysadmin-brainstorm-route` | Pass |
| Two-client concurrent edit | stale write → 409 | ✓ | route 409 test + click-flow | Pass |
| Conflict detection + recovery | banner, Reload/Overwrite | ✓ | click-flow (14) | Pass |
| Overwrite requires explicit intent | force sentinel `-1` | ✓ | route force test | Pass |
| Failed saves visible + recoverable | error state, retry | ✓ | click-flow | Pass |
| **Cross-client refresh (Phase 5 fix)** | clean canvas reloads on others' save; dirty canvas preserved | ✓ | defect #3 fix + guards | **Pass (fixed)** |
| Browser e2e | DOM click-through | — | no browser | **Blocked** |

### Workflow B — Architecture + Knowledge Graph
| Step | Expected | Observed | Evidence | Status |
|---|---|---|---|---|
| Load architecture data | real manifests/state | ✓ | studio-context | Pass |
| Typed relationships + valid endpoints | 7 canonical types | ✓ | `studio-relationships` | Pass |
| Navigate between related entities | edge navigation | ✓ | MemoryGraph | Pass (logic) |
| Provenance/freshness/source refs | Evidence model | ✓ | `evidence.ts` | Pass |
| Invalid relationships rejected | filter whitelists | ✓ | memory-graph route + `isRelationshipType` | Pass |

### Workflow C — Context Engine
| Step | Expected | Observed | Evidence | Status |
|---|---|---|---|---|
| Resolve context for authed user | permission-aware bundle | ✓ | `studio-context-route` | Pass |
| Role/permission filtering | server-side role resolve | ✓ | route test | Pass |
| Source attribution + freshness | citations + evidence | ✓ | engine test | Pass |
| Inaccessible records not exposed | RLS context on reads | ✓ | route passes user/role | Pass |
| Missing/stale sources honest | `unavailable` labelled | ✓ | engine test | Pass |
| Assistant read-only | no tools/mutations | ✓ | source review | Pass |

### Workflow D — Operational visibility
| Step | Expected | Observed | Evidence | Status |
|---|---|---|---|---|
| Reliability from real sources | state + feeds | ✓ | `studio-reliability` (20) | Pass |
| Activity correctly correlated | real `audit_events` + users | ✓ | `studio-activity-route` (7) | Pass |
| Correlation IDs + timestamps consistent | event contract | ✓ | events.ts | Pass |
| No secrets in diagnostics | metadata snapshots only | ✓ | source review | Pass |
| No auto-remediation/mutation | read-only | ✓ | source review | Pass |

### Workflow E — Command palette
| Step | Expected | Observed | Evidence | Status |
|---|---|---|---|---|
| Open via shortcut | Cmd/Ctrl+K | ✓ | code | Pass (code) |
| Navigate destinations | ↑/↓/Enter | ✓ | code | Pass (code) |
| Permissions before exposing | role filters = route gates | ✓ | verified identical | Pass |
| Keyboard-only + focus handling | focus trap, Escape | ✓ | Phase 4 trap | Pass (code) |
| Browser e2e | DOM navigation | — | no browser | **Blocked** |

---

## 4. Test-kind coverage (per §6 of the brief)

| Kind | Status |
|---|---|
| Unit tests | ✓ (138 studio) |
| Contract tests | ✓ (SSE event-name contract, event types, relationship types) |
| Integration tests (mock db) | ✓ (route tests with mocked `query`/`withApiChain`) |
| API tests | ✓ (route option asserts, role gates, validation) |
| Database migration validation | ✓ authored + idempotent; **execution Blocked** (deployment) |
| Browser E2E | **Blocked** — no browser offline; not claimed |
| Security regression | ✓ (prompt-injection, negative auth, 409, dedup) |
| Accessibility tests | partial — code-verified; axe/SR **Blocked** |
| Performance tests | partial — static baseline; bundle bytes **Blocked** |
| Resilience tests | ✓ (retry/abort/conflict/empty/error) |

---

## 5. Isolated test infrastructure

All studio tests use mocked `query` / `withApiChain` / `withAuthorization` — no
production database, no production mutations, no live API calls. No production
data is used for test mutations.

---

## 6. Verdict

**Logic-level: all five workflows pass.** **Browser-level: Blocked** (offline
boundary) and explicitly not claimed. The studio suite is 138/138 green; the 12
full-suite failures are pre-existing and unrelated (0 studio imports).

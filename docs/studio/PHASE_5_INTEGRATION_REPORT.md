# CEJOS — Phase 5 Integration Report

**Phase:** 5 — Cross-phase integration, system verification & release candidate.
**Nature:** integration + stabilization, NOT feature development.
**Method:** inspected the real implementation (git + ledger + source), found and
**fixed** actual integration defects, executed tests, produced evidence. No
proposal-only output.

---

## 1. Actual implementation status (evidence matrix)

Built from repository evidence, not from documentation claims.

| Capability | Planned | Implemented | Integrated | Tested | Verified |
|---|---|---|---|---|---|
| Studio API client (retry/abort/dedup) | ✓ | ✓ | ✓ | ✓ | ✓ `studio-client.test.ts` 10/10 |
| Brainstorm version/conflict handling | ✓ | ✓ | ✓ | ✓ | ✓ `sysadmin-brainstorm-route` + `brainstorm-canvas-click-flow` |
| Knowledge Graph typed relationships | ✓ | ✓ | ✓ | ✓ | ✓ `studio-relationships.test.ts` |
| Context Engine + provenance/freshness | ✓ | ✓ | ✓ | ✓ | ✓ `studio-context-engine` + `studio-context-route` |
| Studio event contracts | ✓ | ✓ | **fixed P5** | ✓ | ✓ `studio-events` + `studio-events-sse-contract` |
| Cross-workspace event coordination | ✓ | ✓ | **fixed P5** | ✓ | ✓ (SSE contract test) |
| Reliability Center | ✓ | ✓ | ✓ | ✓ | ✓ `studio-reliability.test.ts` 20/20 |
| Activity Timeline | ✓ | ✓ | ✓ | ✓ | ✓ `studio-activity-route.test.ts` 7/7 |
| Command palette + deep links | ✓ | ✓ | ✓ | partial | tsc/eslint; browser e2e **Blocked** |
| Design primitives | ✓ | ✓ | ✓ | ✓ | tsc/eslint clean |
| Code-splitting (perf) | ✓ | ✓ | ✓ | partial | bundle bytes **Blocked** (pre-existing build conflict) |
| A11y focus trap | ✓ | ✓ | ✓ | partial | code-verified; axe/SR **Blocked** |
| Security posture | ✓ | ✓ | ✓ | ✓ | source review + regression tests |

**Honest marks:** "Integrated" for the event bus was **false before Phase 5** (see
defects below); it is now true. Browser-level verification is **Blocked** under
the offline-only boundary and is never claimed.

---

## 2. Integration defects found & fixed

### Defect #1 — SSE event-name mismatch (CRITICAL, fixed)

**File:** `src/lib/studio/studioEvents.ts` → `recordStudioSseEvent`.
**What was wrong:** the function recorded the ring-buffer entry under the coarse
SSE event name `"studio"`, but consumers (`useStudioEvents`) subscribe with
`source.addEventListener(<canonicalType>, …)`. EventSource only dispatches on a
matching `event:` field, so **live-emitted events never reached any typed
subscriber**. The entire cross-workspace event coordination was dead — only the
5s DB poll (which used the real type) delivered events, and only after the
monotonic-id migration ran.
**Why it matters:** this is the root of the "event bus" — Brainstorm cross-client
refresh, mission/gap notifications, and reliability refresh all depend on it.
**Fix:** record under `event.type` instead of `"studio"`.
**Test:** new `tests/unit/studio-events-sse-contract.test.ts` (3 tests) pins the
contract for all six canonical types. **Observed: 3/3 pass.**

### Defect #2 — Dead code in EventDedup.shouldApply (LOW, fixed)

**File:** `src/lib/studio/events.ts`.
**What was wrong:** `const s = seq ?? event.id ? 0 : 0; … void s;` — dead,
confusing code (the ternary always yields 0 and is never read). The actual
dedup logic was correct.
**Fix:** removed the dead lines; behavior unchanged.
**Test:** existing `studio-events.test.ts` EventDedup cases. **Observed: pass.**

### Defect #3 — Brainstorm canvas did not subscribe to board updates (HIGH, fixed)

**File:** `src/components/cejos/studio/BrainstormCanvas.tsx`.
**What was wrong:** the canvas published `brainstorm.board.updated` on save but
never **listened** for it. When admin A saved, admin B's canvas kept stale data
until manual reload — breaking Workflow A (two-client concurrent edits) and the
"no stale state after mutations" requirement.
**Fix:** subscribed to `brainstorm.board.updated` with **safe guards** — reloads
only when the local canvas is clean (`isDirtyRef`), no active conflict
(`conflictRef`), and no in-flight save (`saveStatusRef`). A dirty local canvas
keeps its edits; the existing 409 conflict flow surfaces divergence on next save.
Guards use refs so the register-once handler reads current values.
**Test:** `brainstorm-canvas-click-flow.test.ts` (14) + `sysadmin-brainstorm-route`
(22) still pass — no regression to the concurrency state machine. **Observed: pass.**

### Defect #4 — useStudioEvents listener cleanup key mismatch (LOW, fixed)

**File:** `src/components/cejos/studio/hooks/useStudioEvents.ts`.
**What was wrong:** cleanup removed listeners using `Object.keys(handlersRef.current)`
at unmount time, but listeners were registered with the keys at effect time. If a
caller's handler keys changed in between, the wrong keys were removed (leaking
listeners).
**Fix:** capture `subscribedTypes` at subscribe time; cleanup removes exactly those.
**Test:** tsc + eslint clean; existing consumers unaffected.

### Non-defects investigated & cleared

- **Duplicate event delivery (live + poll):** a connected client can receive the
  same logical event twice (live UUID id vs poll BIGSERIAL id differ, so
  `EventDedup` won't catch it). **Impact: low** — all consumers are idempotent
  `reload()` calls, so it causes one redundant re-fetch, not data corruption.
  Documented as an accepted limitation (§5) rather than risk a contract refactor.
- **StudioOverview uses `liveAdapter` directly (bypasses mock mode):** **correct
  by design** — the Studio is a production-facing control plane and must show
  real data; failures surface as `null` → "unavailable", never fake counts. The
  `cejosAdapter`/mock path belongs to the separate `cejos/workspaces` demo
  surfaces, not the Studio.
- **ControlStudio subscribes only to dormant event types:** consistent — those
  types have no in-app publisher, so the subscription is inert until a real
  publisher exists. Labelled dormant in Phase 3.
- **Palette role filters vs route gates:** verified identical (Reliability
  `sysadmin`, Activity `sysadmin+admin`). No over-exposure.
- **`useSystemState` shape vs `/api/sysadmin/state`:** verified field-for-field
  (`kernel.outbox`, `kernel.llmCircuit`, `observability.database/redis`, `backup`).
  No drift.
- **Activity Timeline before/after state exposure:** audit snapshots for
  Studio-relevant resources are operational metadata (title/version/counts), not
  credentials; route is sysadmin+admin gated. No secret exposure.

---

## 3. Cross-workspace integration verification

| Check | Result |
|---|---|
| Shared API client + consistent error handling | ✓ all workspaces via `studioClient`/`studioFetch` |
| Shared loading/empty/error/retry states | ✓ primitives (`LoadingSkeleton`/`EmptyState`/`ErrorState`) |
| Consistent auth/authorization | ✓ server-side role gates on every route; palette filters match gates |
| Correct navigation + deep links | ✓ StudioNav tabs + `?view=` into ControlStudio |
| Context propagation between workspaces | ✓ `useStudioEvents` (fixed) + `useStudioContext` |
| Typed event contracts + lifecycle | ✓ `events.ts` contract + dedup + SSE (fixed) |
| No duplicate/contradictory sources of truth | ✓ single `studioClient`; state route is the one source |
| No stale state after mutations/navigation | ✓ **fixed** for Brainstorm (defect #3); others reload on navigation |
| No hidden mock data in production paths | ✓ Studio uses liveAdapter/studioClient; mock is separate surfaces |

---

## 4. End-to-end critical workflows (status)

| Workflow | Status | Evidence |
|---|---|---|
| A — Brainstorm (edit/save/reload/concurrent/conflict/overwrite/recover) | **Pass** (logic) | `sysadmin-brainstorm-route` (22) + `brainstorm-canvas-click-flow` (14); cross-client refresh **fixed** (defect #3). Browser e2e Blocked. |
| B — Architecture + Knowledge Graph (typed rels, valid endpoints, provenance, invalid rejected) | **Pass** | `studio-relationships.test.ts`; relationship filter whitelists + escapes; provenance/freshness via Evidence model. |
| C — Context Engine (role filtering, attribution, freshness, no inaccessible records, read-only) | **Pass** | `studio-context-engine` + `studio-context-route`; assistant executes no tools/mutations. |
| D — Operational visibility (real sources, correlation, no secrets, no auto-remediation) | **Pass** | Reliability derives from real feeds; Activity reads real `audit_events`; read-only; snapshots are metadata. |
| E — Command palette (shortcut, navigate, permissions, keyboard/focus) | **Pass** (code) | role=dialog + focus trap + Escape + ↑/↓/Enter; permission filters match gates. Browser e2e Blocked. |

---

## 5. Changed files (Phase 5)

| File | Change |
|---|---|
| `src/lib/studio/studioEvents.ts` | defect #1 — SSE event name = `event.type` |
| `src/lib/studio/events.ts` | defect #2 — removed dead code |
| `src/components/cejos/studio/hooks/useStudioEvents.ts` | defect #4 — capture subscribed keys |
| `src/components/cejos/studio/BrainstormCanvas.tsx` | defect #3 — safe cross-client refresh |
| `tests/unit/studio-events-sse-contract.test.ts` | new — pins SSE event-name contract |

---

## 6. Verification summary

| Check | Result |
|---|---|
| Studio suite (15 files) | **138/138 pass** |
| Full suite | 2554 pass / 12 fail / 5 skip — **all 12 failures pre-existing & unrelated** (0 studio imports; 6 known + 1 from the MCP workstream) |
| `tsc --noEmit` (studio files) | 0 errors |
| `eslint` (studio files) | 0 errors |
| `next build` | **Blocked** by pre-existing parallel-route conflicts (unrelated) |

### Accepted limitations (carried, documented)
1. Duplicate live+poll event delivery → redundant re-fetch (low; idempotent consumers).
2. MemoryGraph / StudioOverview do not subscribe to events → reload on navigation (medium; navigation already refreshes them).
3. Browser e2e + axe + bundle-byte measurement → Blocked offline.
4. Migrations authored-not-executed → deployment applies them.

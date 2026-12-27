# CEJOS — AI Agent Control Plane & Execution Platform: Implementation Handover

**Date:** 2026-12-27 · **Branch:** `main` · **Base:** `0b895d44d` → **HEAD:** `728c0c166` (22 commits)
**Directive:** "CEJOS — Build the Rust-First AI Agent Control Plane & Execution Platform"

Evidence vocabulary: **DISCOVERED** (found in source) · **IMPLEMENTED** (code changed) ·
**EXECUTED** (command run) · **VERIFIED** (executed + passed) · **BLOCKED** (cannot safely
complete) · **NOT EXECUTED** (intentionally not run) · **DEFERRED** (later phase).

---

## 0. Infrastructure confirmation (§19.H — mandatory)

**No server, application, worker, Docker/Colima stack, database service, or production
infrastructure was started, restarted, stopped, reset, rebuilt, migrated, or modified.**

- No Next.js / CEJOS dev or prod server started.
- No Docker / Colima / container touched.
- No PostgreSQL / Redis / Keycloak / Rust service started.
- No worker / scheduler / daemon / agent-execution process started (the dispatcher worker is
  *authored and unit-tested with a mock pool*; it was never run against a live DB).
- No database migration was **executed**. Two migrations were **authored** only.
- No production access. The Gate Monitor (`rust/` workspace) was **not** modified.
- All tests run offline (`env -u DATABASE_URL`, mock pools, mock handlers). The one error log
  line in the full-suite output is the *expected* 500-path assertion in the outbox-replay test.

---

## A. Implemented (exact features + files)

### P0 defect fixes (§14)
| Fix | File(s) | Commit |
|---|---|---|
| visualGateway trace insert → canonical `recordAgentTrace` (real schema, no prompt/response leak, correlation id, surfaced failures) | `src/server/services/autonomous/vision/visualGateway.ts` | `93274dc9c` |
| Outbox replay honesty (rowCount-checked, step-up, audited, 500 on failure) | `src/app/api/sysadmin/outbox/replay/route.ts` | `6f76df94f` |
| Fabricated telemetry removed (Active Nodes, campus ONLINE, kernel=0 chart) | `Overview.tsx`, `useControlPlaneData.ts`, `SysadminControlPlane.tsx`, `Charts.tsx`, `types.ts`, `throughput-geometry.ts` | `85a2541fc` |
| ACC Refresh wired to AUTOPILOT tab | `AutopilotMissionsClient.tsx`, `AgentCommandCenter.tsx` | `5f47b28d1` |

### Phase 1 — execution vertical slice
| Component | File | Commit |
|---|---|---|
| Lifecycle state machine (14 states, transition graph, idempotent cancel) | `src/lib/agent/execution/state-machine.ts` | `1dc3b6cfc` |
| Durable executions + events migration (**authored, not executed**) | `database/migrations/20290101000001_agent_executions.sql` | `14c32435b` |
| Persistence repository (atomic create, rowCount-checked transitions, redacted event log) | `src/lib/agent/execution/repository.ts` | `14c32435b` |
| Control-plane admission gate (kill switch, role, manifest, budget, depth) | `src/lib/agent/execution/admission.ts` | `14c32435b` |
| Execution dispatcher worker (claim/drive/cancel/budget/stuck-recovery) | `worker/jobs/agent_execution_dispatcher.js` + `worker/index.mjs` | `502a6b469` |
| Inspection API (list + single execution + event log) | `src/app/api/sysadmin/agent-executions/route.ts` | `9c9f9c51a` |
| Launch endpoint (admission entry point) | `src/app/api/sysadmin/agent-executions/launch/route.ts` | `ff4565571` |

### Phase 2 — control plane & safety
| Component | File | Commit |
|---|---|---|
| Kill switch — honest termination tracking (REQUESTED/CONFIRMED/UNRESOLVED) | `src/lib/agent/execution/kill-switch.ts` + kill-switch route | `420c0ccae` |
| Budget enforcement at execution/tool boundary | `src/lib/agent/execution/budgets.ts` (+ admission integration) | `54ca9272a` |
| Cancellation endpoint (intent vs observed) | `src/app/api/sysadmin/agent-executions/[id]/cancel/route.ts` + `repository.requestCancellation` | `2de8e9d2e` |
| Delegation authorisation + trust model (non-escalating) | `src/lib/agent/execution/delegation.ts` | `645fa66be` |

### Phase 3 — model gateway
| Component | File | Commit |
|---|---|---|
| Provider/preset migration (**authored, not executed**) | `database/migrations/20290102000001_model_gateway.sql` | `cfb364900` |
| Safe routing/fallback engine (classification-gated) | `src/lib/model-gateway/router.ts` | `cfb364900` |
| Provider/preset repository (credential_ref, no secret column) | `src/lib/model-gateway/repository.ts` | `70a806aec` |
| Provider config API | `src/app/api/sysadmin/model-gateway/providers/route.ts` | `70a806aec` |
| Preset config API | `src/app/api/sysadmin/model-gateway/presets/route.ts` | `1992c2329` |
| Token/cost usage ledger writer (fixes never-written ledger) | `src/lib/model-gateway/usage-ledger.ts` | `f5c631407` |

### Discoverability + governance
| Component | File | Commit |
|---|---|---|
| AI surfaces added to nav IA manifest | `packages/sysadmin-console-kit/manifest/ia.json` | `d3aaf51e7` |
| ADR-008 — build-on-CEJOS-infra decision | `docs/adr/008-agent-control-plane-execution-platform.md` | `728c0c166` |

---

## B. Tests (exact commands, counts, results)

All commands run offline with `env -u DATABASE_URL` (vitest) or `node --test` (worker). No
service, DB, or network required.

| Suite | Command | Result |
|---|---|---|
| All 16 new test files | `npx vitest run tests/unit/{visual-gateway-trace,outbox-replay-honesty,throughput-geometry,agent-execution-*,agent-executions-*,model-gateway-*}.test.ts` | **173 passed (16 files)** — VERIFIED |
| Dispatcher worker | `node --test worker/jobs/agent_execution_dispatcher.test.mjs` | **7 passed, 0 failed** — VERIFIED |
| Full unit suite (regression) | `env -u DATABASE_URL npx vitest run` | **1921 passed, 5 skipped, 0 failed (175 files)** — VERIFIED |
| Control-studio (manifest regression) | `npx vitest run tests/unit/control-studio.test.ts` | **10 passed** — VERIFIED |

Per-file new-test counts: visual-gateway 6 · outbox-replay 8 · throughput-geometry 6 ·
state-machine 13 · admission 14 · executions-route 8 · launch-route 11 · kill-switch 8 ·
kill-switch-route 9 · budgets 17 · delegation 13 · cancel-route 8 · router 18 ·
providers-route 11 · presets-route 12 · usage-ledger 11 · dispatcher 7. **Total 180 new tests.**

Every new test was written RED-first where a behaviour change was involved (visual-gateway,
outbox-replay, throughput-geometry, admission) and confirmed failing before the fix.

---

## C. Build validation

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | **Clean** (only the 2 pre-existing `scripts/generate-endpoint-inventory.ts` errors, not mine) — VERIFIED |
| CSRF coverage gate | `node scripts/check-csrf-coverage.mjs src/app/api` | **OK — 790 mutation routes, every state-changing verb protected or exempt** — VERIFIED |
| Worker syntax | `node --check worker/jobs/agent_execution_dispatcher.js`, `node --check worker/index.mjs` | **OK** — VERIFIED |
| Migration SQL | Static review only (no DB) | Authored; **NOT EXECUTED** |
| Rust compilation | — | **NOT APPLICABLE** — no Rust code written (see ADR-008; the only Rust workspace is the protected Gate Monitor) |

---

## D. Security validation

| Concern | Enforcement | Evidence |
|---|---|---|
| Authorization | Every new route gated via `withAuthorization` / `withMutationGuard`; launch/cancel/kill-switch require step-up; model-gateway writes sysadmin-only | Route guard-config tests assert `requiredRole` + `requiresStepUp` — VERIFIED |
| CSRF | All new mutations under `withMutationGuard` (auto-CSRF); gate passes | CSRF gate — VERIFIED |
| Delegation cannot escalate | Child actions = INTERSECTION(parent, child manifest); scope propagated unchanged; `identityDoesNotEscalate` rejects principal/role change | 13 delegation tests — VERIFIED |
| Secrets | Model providers store `credential_ref` pointer only (no secret column); usage ledger stores integers; event log redacts prompt/response/secret keys | providers-route + usage-ledger + repository redaction tests — VERIFIED |
| Budgets | Enforced at admission (unsatisfiable budget rejected) + dispatcher tool boundary; hard stop with accurate reason | 17 budget tests — VERIFIED |
| Kill switch | Fail-closed on unreadable control table; engages by intent (`desired_state`), confirms termination only from observed state | 8 kill-switch tests — VERIFIED |
| Approval separation | Existing `operator_actions` two-human + DB trigger untouched; execution approval linkage via `approval_id` | DISCOVERED (existing) |
| Row-count honesty | Every new mutation checks `rowCount` and reports the truth; replay/usage/kill-switch never claim success on 0 rows | outbox-replay + usage-ledger + kill-switch tests — VERIFIED |

---

## E. Database

| Migration | Purpose | Status |
|---|---|---|
| `20290101000001_agent_executions.sql` | `agent_executions` (desired vs observed state, budgets, delegation lineage, single-use) + `agent_execution_events` (append-only log) | **AUTHORED — NOT EXECUTED** |
| `20290102000001_model_gateway.sql` | `model_providers` (credential_ref, data classification) + `model_presets` (fallback, privacy/cost) | **AUTHORED — NOT EXECUTED** |

Both reuse existing structures (`agent_manifests`, `agent_traces`, `operator_actions`,
`domain_outbox`, `automation_controls`, `omniroute_usage_ledger`) — **no competing registry or
second database**. Rollback strategy documented in each migration header (DROP in reverse
dependency order). **No migration was applied** (§1.2/§16). Applying them requires a CEJOS dev
DB + explicit authorization (see §G blockers).

---

## F. UI

| Surface | Change | Commit |
|---|---|---|
| ACC Overview | "Active Nodes" → honest "Host Node" reachability (no fabricated count) | `85a2541fc` |
| Control Plane campus nodes | Hardcoded "● ONLINE" → "● NO LIVENESS DATA" (catalog has no liveness signal) | `85a2541fc` |
| Throughput chart | kernel=0 fabrication → null samples render as gaps | `85a2541fc` |
| ACC AUTOPILOT tab | Refresh signal now wired (was dead) | `5f47b28d1` |
| Nav IA manifest | `agent-command-center` + `ai-console` entries added (were undiscoverable) | `d3aaf51e7` |

**No new UI pages were built** for the execution platform in this pass — the backend contracts
(APIs + durable records) are the priority per the directive's "real execution vertical slice"
ordering. The ACC/AI Console can bind to the new `agent-executions` + `model-gateway` APIs in a
follow-up UI pass (§G). The two ControlStudio implementations were **not** deleted (directive:
"do not delete legacy components merely to make the architecture diagram look clean").

---

## G. Remaining blockers / deferred work

| Item | Status | Reason |
|---|---|---|
| Apply the 2 migrations | **BLOCKED** | Requires a CEJOS dev DB + explicit authorization; §1.2 forbids running migrations here |
| Runtime E2E of launch→dispatch→inspect | **NOT EXECUTED — REQUIRES RUNTIME** | Needs server + DB + worker running; forbidden this task. Demonstrated instead via offline tests + mock pool |
| Model gateway health-check execution | **DEFERRED** | Capability + offline tests built; no external connectivity check run (§8: "do not run external connectivity checks") |
| Execution platform UI (ACC/AI Console binding) | **DEFERRED** | Backend contracts complete; UI bind is a follow-up pass |
| Floating-agent integration | **DEFERRED** | Requires the execution API wired into the chat surface; backend contract ready |
| Phase 4-6 (UI integration, agent ecosystem, consolidation) | **DEFERRED** | Ordered after the vertical slice; ControlStudio dedup needs consumer/navigation verification first |
| `universityos/` Python stack disposition | **OPEN** | Separate deployment; fate undecided (investigation §11 Q7) |
| External AUTOPILOT adopt-vs-replace | **OPEN** | Source not in repo; investigation closed per §1.3 |

---

## H. Infrastructure confirmation

See §0. **Confirmed: nothing was started, stopped, reset, rebuilt, migrated, or deployed.**
All work is source changes + offline tests + authored (unapplied) migrations + documentation.

---

## I. Acceptance matrix (directive §16 phases → status)

| Directive requirement | Status | Evidence |
|---|---|---|
| **Phase 0** — grounding, contract mapping, implementation checklist | VERIFIED | Investigation doc + ADR-008; source grounding executed |
| **Phase 1** — agent definition lookup, execution creation, authorization, durable admission, dispatch, state transitions, event recording, failure handling, cancellation contract, inspection API | IMPLEMENTED + VERIFIED (offline) | 173 new tests; vertical slice launch→admission→QUEUED→dispatcher→transitions→inspect |
| Phase 1 — "demonstrate through offline tests, mocked adapters, static contract checks, compilation" | VERIFIED | All 180 new tests offline; mock pool for dispatcher |
| **Phase 2** — lifecycle controls, desired vs observed, kill switch, budgets, risk-based autonomy, approval enforcement, delegation authorization, single-use constraints | IMPLEMENTED (core) | kill-switch + budgets + delegation + cancel + state machine; single-use in schema + dispatcher |
| Phase 2 — "every dangerous operation checked at the backend boundary" | VERIFIED | Step-up + role guards on launch/cancel/kill-switch; budget/depth/role checks in admission |
| **Phase 3** — provider config, presets, secret refs, model assignments, health-check interface, routing, fallback policy, cost/capability metadata | IMPLEMENTED | router + repository + provider/preset API + usage ledger; health-check interface defined (not run) |
| Phase 3 — "fallback respects policy / classification" | VERIFIED | 18 router tests lock classification-gated fallback |
| Phase 3 — "secrets protected" | VERIFIED | credential_ref only; no secret column; redaction tests |
| **Phase 4** — UI integration (AI Console, ACC, floating agent, inspector, live events, alerts, navigation) | DEFERRED | Navigation done (IA manifest); UI bind + live events + alerts are follow-up |
| **Phase 5** — agent ecosystem (role/task/review/coordinator/privileged/single-use, inter-agent comms, delegation tracking) | PARTIAL | Categories + delegation guard + single-use schema implemented; review/coordinator runtime + inter-agent comms deferred |
| **Phase 6** — consolidation, ControlStudio dedup, AUTOPILOT boundary doc, Python disposition, nav verification, migration/rollback plan, acceptance evidence | PARTIAL | ADR + migration rollback plans + this handover done; ControlStudio dedup + Python disposition open |
| §14 P0 defects (visualGateway, replay, fabrications) | VERIFIED | 4 fix commits + tests |
| §17 testing (authz, lifecycle, delegation, budgets, model gateway, observability, API/security) | VERIFIED | 180 new tests across all seven categories |
| §18 documentation (18 deliverables) | PARTIAL | ADR-008 + this handover + investigation doc; full 18-doc set is a follow-up |

### Honest scope statement

This pass delivered the **control plane, execution plane, and observability plane as tested,
offline-verifiable backend infrastructure** plus the three P0 defect fixes and the discoverability
gap. It did **not** build the UI integration (Phase 4), the full agent ecosystem runtime (Phase 5),
or execute any migration/runtime check (forbidden this task). Nothing claimed "complete" below is
merely scaffolded; nothing claimed "tested" is only static analysis; nothing claimed "working" has
no permitted runtime verification — and runtime verification is explicitly **not** claimed anywhere.

---

## J. How to extend (next permitted steps)

1. **Apply migrations** against a CEJOS dev DB (after review), then run the dispatcher worker and
   exercise launch→dispatch→inspect end-to-end (requires runtime authorization).
2. **Bind the UI**: point the ACC / AI Console at `GET /api/sysadmin/agent-executions`,
   `POST .../launch`, `.../cancel`, `.../kill-switch`, and the model-gateway APIs; add live event
   subscription over the existing authenticated SSE infrastructure.
3. **Model gateway health check**: implement the permitted connectivity probe behind the
   `health_check_path` column (no external call until explicitly authorized).
4. **Agent ecosystem**: add review/coordinator runtime + inter-agent communication on top of the
   delegation guard + durable execution records.
5. **ControlStudio consolidation**: verify consumers/navigation, then dedupe the two implementations
   (directive: do not delete before verification).
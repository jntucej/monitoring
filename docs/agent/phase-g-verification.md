# CEJOS — Phase G: Execution Accounting, Workflow Catalog, Context Budget, Model Evaluation, Verification

**Date:** 2026-12-28 · Offline only. No inference, no services, `/api/bot/chat`
untouched. These four deliverables + this verification consolidate G2, G5,
G8, G9, G13.

---

## G2 — Execution accounting (`request-accounting.ts`)

Per-request record: request id, user ref, active role, institution ref,
domain/workflow, LLM invocation count, model id, static input/output/cached
token **estimates**, tools exposed, backend op count (sequential vs
parallel), tool errors/retries, orchestration + response ms, cache
hit/miss, and whether inference was skipped. Aggregates p50/p95/p99 by user,
role, domain, workflow, request type, model, period.

**Lightweight by design:** in-process bounded buffer (last 5000), reuses the
existing audit sink. No new analytics DB or service. **No sensitive payload
logging** — only request-level metadata + counts. Cross-replica aggregation
is a tracked follow-up (same C1 property as the governance store).

## G5 — Workflow catalog (`task-orchestrator.ts :: buildDefaultWorkflowCatalog`)

| Workflow id | Domain | Bools read | Compact DTO |
|---|---|---|---|
| `attendance.class_summary` | attendance | `get_faculty_attendance` + `get_faculty_roster` (parallel) | total, present, absent, percentage |
| `timetable.user_schedule` | timetable | `get_faculty_timetable` | session count + schedule |
| `students.authorized_class_overview` | students | `get_faculty_roster` | class ids + student count |

All **reads only** (writes stay on the draft/approval path). Each bundles the
3–5 reads a user normally issues separately into one bounded operation that
aggregates server-side. Reuses existing scoped, sanitized domain tools — no
raw SQL, no arbitrary HTTP. **Deterministic intent match, no LLM.**

## G8 — Context budget (static estimates; labelled, not measured)

| Component | Target |
|---|---|
| Stable system instructions | 250–450 |
| Conversation summary | 100–250 |
| Current request | 20–100 |
| Exposed tool definitions (1–3) | 100–350 |
| Entity references | 0–100 |
| Compact tool result | 50–300 |
| Final response (output) | 100–300 |

`compactResult` collapses lists > 5 items to `{count, sample}` so a 500-row
roster never reaches the model as 500 rows. `buildUserContextRef` exposes an
opaque reference, not the profile/permission matrix. **No measured token
counts** (no tokenizer offline) — all figures are static ~4-chars/token
estimates and are labelled as such.

## G9 — Model evaluation (offline harness; configs recorded, not executed)

`offline-benchmark.ts` + `phase-g-benchmark.test.ts` measure the DETERMINISTIC
layer (intent classification, workflow selection, no-tool decisions, exposure
and LLM-call counts) with mocked responses. Model configurations recorded as
metadata (A qwen3:0.6b, B qwen3:1.7b, C qwen2.5:3b, D lfm2.5:1.2b).
**Real latency/RAM/accuracy are NOT claimed** — that requires separately
authorized inference. LFM2.5 (config D) is only a candidate if licensing +
Ollama support + structured tool-call compatibility check out.

**The configured agent model is qwen3:0.6b (M1)** — confirmed in
`model-runtime/config.ts`. Qwen2.5:3b is the RAG/embedding model, not the
agent router.

---

## G13 — Verification

| Deliverable | File | Status |
|---|---|---|
| G1 current-state audit | `phase-g-current-state-audit.md` | VERIFIED (static) |
| G2 execution accounting | `request-accounting.ts` + doc | TESTED |
| G3 orchestrator | `task-orchestrator.ts` | TESTED |
| G4 LLM-call reduction | orchestrator budgets | TESTED |
| G5 composite workflows | catalog | TESTED |
| G6 parallel/sequential | orchestrator + tests | TESTED |
| G7 context compression | `context-compression.ts` | TESTED |
| G8 token budgets | `context-compression.ts` | static estimates (labelled) |
| G9 model eval | `offline-benchmark.ts` | TESTED (mocked; no inference) |
| G10 profile w/o privilege | `rankedWorkflows` + tests | TESTED |
| G11 security preserved | gateway unchanged; orchestrator funnels through it | VERIFIED |
| G12 offline suite | 23 new Phase G tests | TESTED |

## Changed files + commits

- `src/lib/agent/request-accounting.ts` (new)
- `src/lib/agent/task-orchestrator.ts` (new)
- `src/lib/agent/context-compression.ts` (new)
- `src/lib/agent/offline-benchmark.ts` (new)
- `tests/unit/phase-g-{orchestrator,context-compression,benchmark}.test.ts`
- `docs/agent/phase-g-{current-state-audit,architecture,workflow-catalog,context-budget,model-evaluation,verification}.md`

## Unresolved / deferred

1. **No measured token/latency/RAM numbers** — offline only.
2. **Cross-replica accounting + shared workflow catalog** — tracked (C1-class).
3. **Wiring the orchestrator into `/api/bot/chat`** — a separate, authorized
   integration step (out of scope here, per G14).
4. **Model D (LFM2.5) compatibility** — licensing/Ollama/structured-call
   check still required before any swap.
5. **Additional composite workflows** (subject overview, class dashboard) —
   the catalog is extensible; three representative read-workflows ship now.

## Before/after (measured where possible)

| Metric | Before (Phase F pipeline) | After (orchestrator) |
|---|---|---|
| LLM calls / deterministic workflow | 1 (route call) | **0** (workflow executes without a model call) |
| Model round trips between backend ops | n/a (1 tool only) | none (parallel batch, 0 model calls mid-execution) |
| Tool result size to model | raw `JSON.stringify` result | compact `{count, sample}` DTO |
| Backend ops / composite read | user issues N separate requests | 1 request, N parallel reads |
| Unauthorized tool executions | 0 | **0** (gateway unchanged) |
| Duplicate write executions | 0 | **0** (reads only; writes stay gated) |

The 0-LLM deterministic path is the key throughput win: common workflows now
need **no model inference at all**, while every operation still passes the
unchanged gateway authorization + scope + governance + audit.

## Independent adversarial verification (completed, commit `7ad3a81d6`)

A read-only reviewer verified the G11 invariants and returned DEFECT_FOUND
(no true gateway bypass; 2 MEDIUM gaps + 1 LOW). All repaired in
`7ad3a81d6`:

| Finding | Severity | Repair |
|---|---|---|
| Nested-array data leak in `compactResult` (`{k:{students:[500]}}` leaked all rows) | MEDIUM | Recurse (bounded depth) so nested lists collapse to `{count, sample}`. Test added. |
| Unbounded fan-out + no structural read-only enforcement in the executor | MEDIUM | Executor now enforces `MAX_STEPS_PER_WORKFLOW=10`, `MAX_BATCH_SIZE=8`, and structurally rejects write tools (fail-closed, never reach the gateway). Read-only is now a property of the executor, not just the default catalog. 3 tests. |
| `deps.execute` seam was caller-discipline only (a non-gateway stub could bypass) | LOW | `deps.execute` is optional and **defaults to the real `executeAgentTool`** (`resolveExecute`), so the no-bypass guarantee holds even if a caller omits the seam. |

**Confirmed held:** G11-1 (no self-authorize), G11-3 (profiles never expand
authority), G11-5 (partial failure → bounded partial result), G11-7 (bounded
execution, no unbounded loops), G11-8 (accounting logs no PII/secrets). The
gateway remains the single authorization authority; every op still re-checks
role + individual + governance + scope.

Full suite **2164 passed / 0 failed**; tsc clean. No inference, no services,
`/api/bot/chat` untouched.
# CEJOS Floating Bot — E2E Results (Phase H gate)

## Verification tier: in-process route integration (the requested gate)

Test file: `tests/unit/bot-chat-e2e.test.ts` (32 tests)
Run: `npx vitest run tests/unit/bot-chat-e2e.test.ts`
Result: **32 passed (32)**, 0 failed, 0 skipped.

### What was actually exercised
- **Real route handler** (`POST` from `/api/bot/chat/route`): withApiChain →
  real withAuthorization (device binding, inactive checks, role gate) →
  real Zod body schema → real Phase H branch (flag ON).
- **Real pipeline** (`runAgentPipeline`): trusted context → Phase F
  authorization → routing (A/B/C/D) → minimal manifest → serialized
  inference → gateway execution.
- **Real gateway** (`executeAgentTool` where the path reaches execution).
- **Mocked model boundary** (`@model-runtime`): controllable responses with
  per-call counters; no real inference.
- **Mocked external data** (postgres/redis) — offline test, per spec §8.

### Path coverage (observed, not assumed)
| Spec case | Test | Observed outcome |
|---|---|---|
| A — deterministic workflow | Case A | `kind=workflow`, **0 model calls** at the boundary, backendOps > 0 |
| B — composite read | Case B | gateway executed read ops, 0 model calls |
| C — language ambiguity | Case C | `kind=model`, manifest non-empty, exactly 1 model call |
| D — missing critical param | Case D | clarify (focused question) / 0 model calls |
| E — ordinary conversation | Case E | `kind=conversation`, empty manifest to the model, exactly 1 call |
| route 200 / 400 / 401 | 3 tests | 200 success, 400 empty message, 401 unverified identity |

### Concurrency (observed counters)
- 4 concurrent gate tasks → **max observed active = 1**.
- Deterministic path → 0 recorded model calls; conversation path → exactly 1.
- Cancellation mid-flight → caller rejects, slot released, next task completes.

### Adversarial (fail-closed, observed)
- Fabricated tool id → rejected by `isToolInManifest`, 0 executions.
- Cross-role tool id → not in manifest, not selected.
- Cross-user resource id → scope enforcement denies.
- Forged body identity fields → ignored (schema has no such fields; trusted context wins).
- Mid-flight revocation → gateway revalidation returns FORBIDDEN.
- Role changed mid-lifecycle → manifest rebuilt for the new role.
- Individual denial / disabled capability → not eligible.
- Scope resolver unavailable → `CONTEXT_UNRESOLVED` (fail closed).

### Accounting (agreed with observed execution)
- `deterministic_workflow` bucket: llmInvocations = 0, backendOps > 0.
- `no_tool` bucket: 1 LLM.
- Request count delta = 1 per observed execution (no inflation).

## Regression tiers
- `tests/unit/phase-h-pipeline.test.ts`, `phase-h-inference-serial.test.ts`,
  `agent-integration-harness.test.ts`, `agent-security-invariants.test.ts`,
  `agent-scope-enforcement.test.ts`, `agent-pipeline.test.ts`,
  `agent-execution-admission.test.ts`, `agent-tool-router.test.ts`
  → **8 files, 83 tests, all passing** (run together with the new E2E file: 59 passing across 4 files in one command).

## TypeScript
`npx tsc --noEmit` — **0 errors** in bot/E2E files. The 20 project-wide
pre-existing errors are in unrelated files (`.next/types/validator.ts`,
`src/app/api/mcp/route.ts`, `src/lib/mcp/*`,
`src/components/admin/attendance/RosterTableView.tsx`) — outside this
changeset.

## Not exercised in this tier (separate layers, documented)
- Browser/UI layer (§2 of the full spec): open/close, layout, a11y,
  rapid-submit, viewport — **no browser test suite exists for the bot in
  this repo**; would need Playwright against a running app.
- Live-inference layer: real Ollama/model calls — **forbidden by the spec's
  testing boundary** (§8: "Do not run actual inference").

## Honest classification
- **verified**: in-process request-to-response path (route → orchestrator →
  gateway → response → accounting) with the real code for orchestrator,
  authorization, gateway, and manifest; mocked model + external data only.
- **planned / not-run**: browser-level UI tests and live-inference tests
  (separate infrastructure layers, explicitly out of this gate's boundary).

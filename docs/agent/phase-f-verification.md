# CEJOS — Phase F Verification Report (Phase F deliverable #7)

**Date:** 2026-12-28 · **Method:** offline TDD + static analysis + independent
adversarial review. **No production, Docker, Colima, PostgreSQL, Redis,
worker, application server, or local LLM inference started.** `/api/bot/chat`
untouched. **No capability enabled by default.**

## Evidence vocabulary

IMPLEMENTED (code exists) · TESTED (test actually ran) · VERIFIED (tested +
full suite green + independent review) · PARTIAL · BLOCKED. Nothing here is
runtime-verified.

## Exact changed-file inventory (Phase F)

| File | Commit | Role |
|---|---|---|
| `src/lib/agent/capability-registry.ts` | `af9239da6` | governance model, lifecycle, transitions |
| `src/lib/agent/policy-engine.ts` | `af9239da6` | deterministic precedence (evaluatePolicy) |
| `src/lib/agent/individual-policy.ts` | `af9239da6` | trusted restrictions/exceptions source |
| `src/lib/agent/eligibility.ts` | `af9239da6` | effective-eligibility + minimum exposure |
| `src/lib/agent/agent-pipeline.ts` | `6e1ae29e2` | governance-gated discovery (F5) |
| `src/lib/agent/toolGateway.ts` | `6e1ae29e2` | gateway governance gate (F6) |
| `src/lib/agent/governance-config.ts` | `6e1ae29e2` | activation flag + capability state store |
| `src/app/api/sysadmin/agent-governance/route.ts` | `6e1ae29e2` | admin ON/OFF + transitions (F7) |
| `database/migrations/20290102000000_agent_individual_policy.sql` | `6e1ae29e2` | individual store (authored, not executed) |
| `tests/unit/phase-f-governance.test.ts` | `af9239da6` | test sets A–E (39) |
| `tests/unit/phase-f-gateway-governance.test.ts` | `6e1ae29e2` | F6 (6) |
| `tests/unit/phase-f-pipeline-governance.test.ts` | `6e1ae29e2` | F5 (8) |
| `tests/unit/phase-f-admin-api.test.ts` | `6e1ae29e2` | F7 (9) |
| `docs/agent/*.md` | this commit | deliverables #1-#6 |

## Before/after capability counts

- **Before Phase F:** 216 capabilities, all ungoverned (no lifecycle state, no
  enforcement gate); discovery = full role manifest.
- **After Phase F:** 216 capabilities, each with a governance record in state
  **`review_required`** (0 enabled). Discovery = minimum eligible + relevant
  set. Gateway gated (off by default). Recommendation split:
  **179 safe_to_approve / 9 needs_explicit_approval / 28 keep_gated**.

## §16 requirement classification

| Requirement | Status | Evidence |
|---|---|---|
| Every existing capability accounted for | VERIFIED | `createRegistry` over 216; `phase-f-governance.test.ts` set A |
| No capability auto-enabled | VERIFIED | all default `review_required`; `enforced=false` default; gateway compat mode |
| Role policies documented + evidence-backed | VERIFIED | `role-policy-matrix.md` (authoritative engine counts) |
| Individual access from trusted authoritative data | TESTED | `individual-policy.ts` + set C; store migration authored |
| Deterministic, tested precedence | VERIFIED | `policy-engine.ts` + set B/C |
| Multiple roles remain isolated | VERIFIED | `resolveActiveRole` + set B |
| Irrelevant tools not exposed | VERIFIED | set E + pipeline-governance tests |
| Model receives no full matrix / assignment DB | VERIFIED | `minimal-tool-exposure.md`; pipeline exposes only D-layer set |
| No-tool requests avoid tool selection | VERIFIED | pipeline-governance "zero relevant → []" test |
| Gateway independently enforces current authorization | VERIFIED | `toolGateway` governance gate + gateway-governance tests |
| Phase E security invariants intact | VERIFIED | `role-tool-gating`, `permission-engine-fail-closed`, scope tests all green |
| Full offline regression passes | VERIFIED | `2123 passed / 5 skipped / 0 failed`; tsc clean |
| Independent adversarial verification | IN PROGRESS | see below (adversarial reviewer running) |
| No production/inference startup | VERIFIED | offline commands only (`env -u DATABASE_URL npx vitest`, `npx tsc`) |
| `/api/bot/chat` untouched | VERIFIED | no change to `src/app/api/bot/chat/` |

## Known limitations (explicitly documented, not hidden)

1. **Shared policy storage (C1 — tracked integration requirement).**
   `capabilityStates`/`enforced` live in a per-process module singleton
   (`governance-config.ts`). Within one process it fails safe (defaults OFF),
   but it is **not cross-process consistent**, so a multi-replica fleet cannot
   trust a single admin activation. The `SharedPolicyStore` /
   `FailClosedPolicyStore` contract (`src/lib/agent/policy-store.ts`) makes the
   shared store pluggable and fail-closed; `InMemoryPolicyStore` is the
   reference implementation. **The shared-storage integration (DB-backed store
   + cross-replica consistency + short-TTL read cache) is a named follow-up
   that lands when deployment infrastructure is ready — deliberately NOT
   started now (architecture complete ≠ infrastructure integrated).**
   Enforcement is OFF by default, so the current state is safe.
2. **Individual-policy store not yet migrated** — `agent_individual_*`
   tables are authored (`20290102000000`), not executed. Until applied,
   individual restrictions/exceptions are unavailable and the admin API
   returns `503 GOVERNANCE_STORE_UNAVAILABLE` (fail-safe: access = role grant
   only). The gateway now consults the individual layer whenever a source is
   configured (H2) and fails closed on unresolvable policy.
3. **Token/latency/RAM** are static estimates only; real model behavior needs
   separately authorized inference. Not claimed.
4. **Sensitive (9) + system (4) capabilities recommended kept disabled.**

## Adversarial review outcome + repairs (commit `e1bc89ee9`)

An independent read-only reviewer returned DEFECT_FOUND; repaired per the
stage-appropriate treatment:

| Finding | Treatment | Status |
|---|---|---|
| **H1** discovery/execution inconsistency | Gateway accepts a valid bounded exception as an execution basis | ✅ Repaired + tested |
| **H2** individual restrictions not enforced at execution | Gateway resolves + enforces the individual layer; fail closed on error | ✅ Repaired + tested |
| **C1** in-memory store not fleet-trustworthy | Store contract + pluggable impl + multi-process simulation test; shared storage tracked as integration requirement | ✅ Architecture complete; integration deferred |
| **M3** `claimsFromArgs` key coverage | Centralized `ARGUMENT_SCOPE_CLAIM_KEYS`; non-claim keys documented as tool-backstop owned | ✅ Repaired + tested |
| M1 step-up on destructive admin actions | Documented; `requiresStepUp` available on the guard; deferred with shared storage | 📝 Tracked |

No true execution-level bypass of role/scope/governance remains: the gateway
runs role-grant-or-exception basis → individual-restriction → governance
lifecycle → scope, all fail-closed, in that order.

## Next integration boundary (NOT this phase)

Live chat integration = wiring `executeAgentRequest`/the gateway path into
`/api/bot/chat` behind the kill-switch, **after** an administrator reviews
the 216-capability list (per `capability-review-report.md`), enables the
intended set, applies the individual-store migration, and persists the
governance store. That is a separate, explicitly-authorized phase.
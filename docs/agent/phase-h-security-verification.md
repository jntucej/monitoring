# CEJOS — Phase H Security Verification

**Date:** 2026-12-28 · **Method:** offline tests + static trace. No inference.

## The non-negotiable invariant (re-verified)

Every operation in the Phase H path executes via
`executeAgentTool` → permission engine → individual restrictions → governance
lifecycle → trusted scope → audit. The orchestrator's execution seam
**defaults to the real gateway** (`resolveExecute` in
`task-orchestrator.ts`); a caller that omits it cannot bypass the gateway.
The minimal manifest is a discoverability aid only — it is never trusted at
execution.

## Executed negative / security tests (`tests/unit/phase-h-security.test.ts`)

| §9 | Scenario | Result |
|---|---|---|
| 22 | Every selected op passes through the existing gateway | ✅ (default seam = `executeAgentTool`; no `execute` override injected) |
| 23 | Revocation after discovery blocks execution | ✅ individual restriction → op denied → DTO shows 0/partial |
| 24 | Scope/assignment change after discovery blocks stale access | ✅ scope check re-runs at the gateway per op |
| 25 | Composite workflow failure → correctly labelled partial result | ✅ `ok:false` steps counted as errors; bounded DTO, no throw |
| 26 | A read workflow cannot execute a write step | ✅ `prepare_marks` step rejected; only the read ran |
| 27 | Internal op counts + fan-out remain bounded | ✅ `backendOps ≤ 10`, `parallelOps ≤ 8` |
| 8 | Fabricated tool id rejected | ✅ not in manifest; never executed |

## What is NOT yet covered (honest limits)

- **Active-role-change and cross-institution/cross-department** end-to-end
  through the *route* are verified at the **unit** level by the Phase E/F
  scope + role-isolation tests (`agent-scope-enforcement`, `gateway-scope-*`,
  `role-tool-gating`), re-run green. They are not re-exercised through a
  live route here (no runtime).
- **Unavailable authorization/scope resolver → fail closed** is covered by
  the Phase E scope tests (`resolver failure = deny`) and the H2
  fail-closed individual layer (`phase-f-gateway-individual`).
- **Cross-replica** inference serialization is in-process only (C1-class);
  a shared coordinator is a tracked follow-up.

## Regression (must stay green — re-run)

- Phase F governance (`phase-f-governance`, `phase-f-gateway-*`,
  `phase-f-admin-api`, `phase-f-pipeline-governance`) — green.
- Phase G (`phase-g-orchestrator`, `phase-g-context-compression`,
  `phase-g-benchmark`) — green.
- `role-tool-gating`, `agent-scope*`, `gateway-scope*`,
  `permission-engine-fail-closed` — green.
- Legacy `/api/bot/chat` behavior is unchanged when the `agent_minimal_exposure`
  feature is **off** (default).

## Verdict

No authorization bypass introduced. The new discovery/exposure layer adds no
execution authority; it only narrows what a request may see. Execution
security is preserved by the unchanged gateway + scope + governance +
individual layers, re-validated at every op.
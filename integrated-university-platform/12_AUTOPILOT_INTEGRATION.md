# 12 — AUTOPILOT Integration

AUTOPILOT = governed autonomous execution, **not** an unrestricted service. Running today as
`gate_autopilot` (Rust, :8401) with its own `autopilot_runtime` DB. Frozen decisions stand:
concurrency = 1, model gateway, worker model, resource budgets — no ADR amendment implied.

## The governed loop (target)
1. Receive an authorized institutional task.
2. Assemble **permitted** context (Rust memory, tenant/scope-aware).
3. Select appropriate agent or workflow (5 agents: university-core, student-services, academic,
   infrastructure, administration).
4. Generate a plan (LLM).
5. **Evaluate policy** — Rust deny-by-default engine checks the plan action-by-action.
6. Request **human approval** when the action is high-impact (approval bound to exact
   action+target+params, `expires_at`).
7. Execute authorized operations.
8. Observe results.
9. Recover from permitted failures (bounded retries, explicit budget).
10. Verify completion (deterministic, not model self-report).
11. Record the audit trail.

## Hard invariants
- **LLM plans are not permissions.** Model output must pass deterministic policy checks before it
  may act.
- Agents receive **only** the permissions they need (least privilege, capability intersection).
- Memory retrieval is **tenant- and permission-aware**.
- High-impact institutional actions require **human approval**.
- Failed operations must **not** be silently reported as successful (verify, don't assert).
- AUTOPILOT **cannot bypass the read-only Gate Monitor connector** — no write path to Gate data.
- AUTOPILOT failure must not stop Gate Monitor (fault isolation).

## Connect to domains
- university-core → orchestration/registry.
- student-services → Campus OS student/academic (RO read, writes only under approved workflow).
- academic → attendance/eligibility policy derivation.
- infrastructure → service/ops actions within its own scope.
- administration → authorized admin operations via approval-gated execution.

## Verification (Stage 6)
Permitted action executes; unauthorized denied with stable `reason_code`; approval required → blocks
until grant; expired/param-changed approval re-requires; failure recovers within budget or reports
failure honestly; audit record present for every consequential step.

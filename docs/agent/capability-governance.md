# CEJOS — Capability Governance (Phase F deliverable #1)

**Status:** Implemented (offline) · **Method:** TDD + static analysis. No
capability is auto-enabled; `/api/bot/chat` untouched; no services started.

## The four separate concepts (do not conflate)

| Layer | What it is | Where | Sent to LLM? |
|---|---|---|---|
| **A. Endpoint inventory** | All routes/methods/handlers + system-internal interfaces | `docs/agent-tool-catalog.md` (1642 candidates) | **Never** |
| **B. Capability registry** | Authoritative security/governance definition of an operation | `src/lib/agent/capability-registry.ts` + `docs/agent/capability-review-report.md` | **Never wholesale** |
| **C. Agent tool registry** | Reviewed, narrowly-scoped operations an LLM may invoke | `AgentToolIdentity` (216) + `toolGateway.ts` | Only the exposed subset |
| **D. Runtime exposure manifest** | The SMALLEST eligible + request-relevant tool set for this request | `eligibility.ts` → `agent-pipeline.ts` | **Yes — only this** |

The LLM sees only layer D, generated per request. A, B, C stay server-side.

## Capability record fields

`CapabilityRecord` carries: `id` (stable), `domain`, `name`, `description`,
`handler`, `sourceEndpoints`, `allowedRoles`, `deniedRoles`, `scope`
(own/assigned/department/institution/system/none), `risk`
(read/sensitive_read/write/critical), `approvalRequired`, `stepUpRequired`,
`argumentSchema`, `auditEvents`, `dependencies`, `state`, `owner`,
`reviewEvidence`, `recommendation`.

## Lifecycle states (validated transitions)

```
candidate → review_required → approved → enabled
                    │            │        │
                    ↓            ↓        ↓
                 rejected   disabled  deprecated (terminal)
```

- `assertValidTransition` throws on illegal moves (e.g. `review_required →
  enabled` directly is forbidden — must pass `approved`).
- **Only `enabled` is exposed/invocable.** `approved` does not mean enabled.
- `disabled` / `rejected` / `deprecated` are never exposed.
- Unknown capability IDs fail closed.
- Default state for all 216 is **`review_required`** (never auto-enabled).

## Enforcement (activation-flagged)

`governance-config.ts` holds the in-process governance store:
- `enforced: false` **default** (compat mode — Phase E behavior preserved).
- `enforced: true` (admin-activated post-review): the gateway executes only
  capabilities in `capabilityStates === "enabled"`.
- `setEnforced` / `transitionCapabilityState` record who/when/why.

This is a controlled admin decision, not a silent default. In a
multi-process deployment the store is in-memory per process; persisting it
across processes is a named follow-up (the migration
`20290102000000_agent_individual_policy.sql` + a capability-governance table).

## Administrative control

`/api/sysadmin/agent-governance` (admin + sysadmin, POST CSRF-guarded):
- **GET** — enforcement state, lifecycle histogram, per-capability view,
  and the "safe to approve" recommendation counts.
- **POST** — `set-enforced`, validated `transition`, individual
  `restrict`/`exception` (identity always from the verified auth context).

Hierarchy: **Agent Control → Institution → Domain → Capability → Role Policy
→ Individual Exceptions.** No 216-checkbox-per-user screen.

## Related docs

- `capability-review-report.md` — what is safe to approve vs keep disabled
- `role-policy-matrix.md` — per-role grants (authoritative engine counts)
- `individual-access-policy.md` — restrictions + bounded exceptions
- `minimal-tool-exposure.md` — discovery + context compression
- `authorization-precedence.md` — the full deterministic algorithm
- `phase-f-verification.md` — evidence + final classification
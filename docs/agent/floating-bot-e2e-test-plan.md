# CEJOS Floating Bot — End-to-End Test Plan (Phase H gate)

## Scope (per spec)
Full request-to-response path: browser → floating bot → `/api/bot/chat` route
→ trusted user-context → Phase F authorization filter → deterministic workflow
classification → request-relevance filter → minimal tool manifest → single
serialized inference (global concurrency = 1) → real gateway → result
processing → HTTP response → accounting.

## What is real (NOT mocked)
- `withApiChain` (auth chain + Zod body validation + rate-limit + logging)
- `withAuthorization` (device-binding, inactive-account, password-change, role gate)
- `runAgentPipeline` (trusted context, Phase F precedence, Path A/B/C/D routing)
- `computeEligibleTools` + capability registry (lifecycle-gated discovery)
- `routeRequest` (deterministic, no LLM)
- `buildMinimalManifest` + `isToolInManifest` (request-scoped exposure)
- `inferenceGate` (serialized global inference, abort-safe)
- `executeAgentTool` (gateway: role-grant/exception, individual restriction,
  governance, scope enforcement, budget)
- `requestAccounting` (durable rolling record)
- task-orchestrator (deterministic workflows)

## What is mocked (external boundaries only)
| Boundary | Seam | Reason |
|---|---|---|
| postgres | `@/lib/postgres` query | offline data source |
| redis | `redis` package | no network |
| model provider | `@model-runtime` | controllable counters; no real inference |
| kill-switch | `@/lib/kill-switch` | feature flag ON for test |
| bearer resolution | `requireAuthenticatedUser` | token verification is external |
| faculty context | `@/lib/faculty/context-resolver` | canned assignment data (same seam as `phase-h-pipeline.test.ts`) |

## Fixture users (9)
- Two faculty, same active role, different class/subject assignments
- Multi-role user, one explicitly active
- Student (own academic info), HOD (departmental), admin (enabled admin capability)
- Individual restriction (no class scope), individual exception, disabled capability, invalid scope

## Test cases
- Route lifecycle: Cases A–E (deterministic, composite, ambiguity, missing param, conversation) + 200/400/401
- Manifest isolation: same-role/different-scope verdicts; no cross-user leakage; restricted smaller set
- Concurrency: global = 1; zero-or-one; malformed output bounded; cancellation releases slot
- Adversarial: fabricated id, cross-role tool, cross-user resource, forged fields, mid-flight revocation, role change, individual denial, unavailable resolver
- Accounting: recorded per-path, counts agree with observed execution

## Execution boundary
In-process, offline. No production services, no real inference, no
Docker/Postgres/Redis/Ollama. Browser-level UI tests are a separate layer
(not in scope for this in-process E2E gate).

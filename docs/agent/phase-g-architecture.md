# CEJOS — Phase G Architecture (G3–G6)

**Date:** 2026-12-28 · **Method:** offline implementation + TDD. No
inference, no services, `/api/bot/chat` untouched.

## The one-line principle

> The user says what they want. CEJOS picks the workflow. The server runs the
> operations. The LLM only does the language/reasoning that actually needs it.

## Request flow

```
User request
  → User Context Resolver (server-side identity/role/scope — trusted)
  → Task Router (deterministic, NO LLM): no_tool | deterministic | ambiguous | complex
      ├─ deterministic  → composite workflow → parallel/sequential reads →
      │                   server-side aggregation → compact DTO            (0 LLM calls)
      ├─ no_tool        → conversational reply (or 0 LLM if answered directly)
      ├─ ambiguous      → clarification with only authorized choices       (≤1 LLM call)
      └─ complex        → bounded LLM plan (≤3 calls) → parallel reads → synthesis
  → toolGateway (role + individual + governance + scope — UNCHANGED, fail-closed)
  → compact result → response
```

## Modules

| Module | Responsibility | Reuses |
|---|---|---|
| `task-orchestrator.ts` | classification, workflow selection, composite/parallel/sequential execution, aggregation, DTO projection, accounting | `executeAgentTool` (never self-authorizes) |
| `request-accounting.ts` | per-request LLM/op/token/duration capture, p50/p95/p99, bounded buffer | existing audit sink |
| `context-compression.ts` | compact user-context ref, result compression, profile-based discovery ranking (no authority expansion) | `ResourceScope` |
| `offline-benchmark.ts` | deterministic routing/benchmark harness (mocked, no inference) | `task-orchestrator` catalog |

## LLM-call budgets (target policies, not measured results)

| Request class | LLM calls | Backend ops |
|---|---|---|
| No-tool / general conversation | 1 (reply) or 0 | 0 |
| Deterministic workflow | **0** | bounded (2–8 reads, parallel) |
| Model-assisted read | 1 (+1 optional synthesis) | 1 |
| Composite report | 1 (+1 optional) | several, parallel |
| Complex multi-step | ≤3 | bounded |

## Parallel/sequential execution (G6)

- Steps share a `batch` key → run concurrently (bounded fan-out = batch size).
- Batches run sequentially (explicit dependency ordering).
- Per-request concurrency limit = batch size; no uncontrolled fan-out.
- **Partial failure → partial result** (bounded DTO still produced), not a throw.
- Reads only; writes stay on the existing draft/approval path.
- Every op still passes through the gateway (authorization intact).

## What did NOT change

- `toolGateway`, `permission-engine`, `scope-resolver`, Phase F governance —
  **untouched.** The orchestrator calls into them; it adds no new authority.
- No new model, no second resident model, no vector DB, no new service.
- `/api/bot/chat` is not wired to the orchestrator in this phase (integration
  is a later, authorized step).
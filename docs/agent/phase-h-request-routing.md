# CEJOS — Phase H Request Routing

**Date:** 2026-12-28 · **Method:** offline TDD. No inference, no services,
`/api/bot/chat` default unchanged (feature flag off).

## The locked design (implemented, not re-litigated)

```
authorization first  →  request relevance second  →  minimal manifest third
        +  at most ONE sequential model invocation  +  gateway revalidation at execution
```

No extra agents, no per-user models, no new infrastructure.

## The four paths (`request-routing.ts :: routeRequest`)

| Path | Trigger | LLM calls | Tools exposed | Backend ops |
|---|---|---|---|---|
| **A — deterministic workflow** | a known composite workflow matches AND the user is authorized for all its steps | **0** | none (the composite covers it) | bounded, parallel reads via gateway |
| **B — clarify** | data requested but a critical parameter is missing, OR a workflow matched but the user lacks a required tool | **0** | none | 0 |
| **C — language ambiguity** | a relevant, authorized tool set exists but the request needs language interpretation | **1** | minimal manifest (≤ `maxTools`) | 1 op via gateway |
| **D — conversation** | no relevant authorized tool; ordinary talk | **1** (shared model, no tool schemas) | 0 | 0 |

## Relevance filter (separate from authorization)

Authorization (Phase F) produces the **eligible set**. Relevance then narrows
it by domain + id-token + intent matching against the request. A user may be
authorized for 30 tools but have **only the 1–3 relevant ones exposed** for a
request. Composite workflows are preferred: when one covers the request, Path
A runs it and exposes **zero** tool schemas.

**No fallback to the full registry** — if nothing relevant is authorized, the
request clarifies (B) or converses (D); it never dumps the user's whole
eligible set.

## Single-inference guarantee

- Path A/B: **0** model calls.
- Path C/D: **1** model call, serialized through `inferenceGate`
  (global concurrency = 1).
- After a tool executes, results are rendered by **deterministic** DTO
  formatting — no second completion. Malformed model output fails safe
  (no retry loop, no model fallback, no second completion).

## What reaches the model (Path C only)

The user's request + the minimal definitions of the relevant, already-authorized
tools (id + one-line description + strict param schema). Never the full
registry, permission matrix, role list, assignments, other users' tools,
internal URLs, DB details, or policy reasoning. A fabricated tool ID is
rejected unless it is in the exact request-specific manifest **and** passes
the gateway.

## Failure handling

- Unresolved/invalid active role → stop, request correction (fail closed).
- Unavailable scope or individual-policy resolver → deny/clarify (fail closed).
- Gateway op denial (revocation, scope change, individual restriction) →
  partial/bounded result, labelled, not a throw.
- Inference wait deadline exceeded / abort → safe rejection, no hang.

See `phase-h-security-verification.md` for the executed negative tests.
# CEJOS — Minimal-Tool Exposure (Phase F deliverable #4)

**Date:** 2026-12-28 · **Goal:** the LLM receives only the minimum relevant,
authorized tool definitions for the current request — never the full 216
registry, endpoint inventory, permission matrix, or assignment database.

## The reduction chain

```
Authenticated Request
  → Active Role (server-resolved, never merged)
  → Effective Policy (global/institution/lifecycle/account/role/individual)
  → Trusted Scope (institution/department/classes/subjects, server-side)
  → Eligible Tools (computeEligibleTools)          [narrow: authorized set]
  → Request Relevance (router domain+keyword)      [narrow: only what matches]
  → Minimal Tool Manifest (discoverTools)          [the only thing the LLM sees]
  → LLM
```

Each step only **narrows**. Nothing downstream re-widens the set.

## No forced minimum (ceiling, not floor)

The 3–8 figure is a **discovery ceiling**, never a target. The router emits
only tools that are relevant:

| Request | Tools exposed |
|---|---|
| "hello" / needs no tool | **0** (model replies conversationally; no tool-selection call) |
| "show my attendance" | **1** (`get_*_attendance`) |
| "attendance and marks" | **2** |
| broad multi-domain ask | up to the `maxTools` ceiling |
| ambiguous / unrecognized | **0** or clarification — never padded with unrelated tools |

An authorized tool is **never** force-added to reach a minimum.
(`tests/unit/phase-f-pipeline-governance.test.ts` +
`tests/unit/phase-f-governance.test.ts` set E.)

## What the LLM receives (and only this)

1. The user's current message.
2. Minimal conversation history.
3. The exposed tool definitions (compact: name + one-line description +
   param names). Detailed validation/policy stays server-side.
4. Minimal entity choices / opaque references when genuinely ambiguous —
   only authorized ones, never the whole assignment database.
5. Minimal tool results needed to complete the request.

## What the LLM never receives

- the full 216-capability registry, the endpoint inventory, all 42 roles,
  the user's permission matrix, the whole department/assignment DB, other
  users' data, irrelevant tool schemas, internal authorization details, or
  instructions to run SQL/arbitrary APIs.

**The LLM is a request interpreter and tool selector, not the permission
engine.** Authorization, scope, lifecycle, and individual overrides are
enforced server-side at the gateway, independently of anything the model saw.

## Server-side binding over model-side reconstruction

When the backend can resolve a class/subject/department unambiguously from
the user's authoritative assignments, it binds that reference itself and does
not ask the model to reconstruct it. The model may name an entity through a
constrained reference; the gateway validates it against the resolved scope
(`assertScopeAllows`) and denies anything out of scope or cross-institution.

**Reproduce:** `env -u DATABASE_URL npx vitest run
tests/unit/phase-f-pipeline-governance.test.ts tests/unit/agent-inference-benchmark.test.ts`
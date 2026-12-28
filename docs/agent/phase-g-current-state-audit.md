# CEJOS — Phase G Current-State Audit (G1)

**Date:** 2026-12-28 · **Method:** static source inspection + offline tests only.
**No Ollama, no inference, no services started.** Where a number cannot be
measured offline it is marked **unmeasured** with a static estimate + assumptions.

## 1. Actual configured models (verified, not assumed)

| Tier | Model | Source | Note |
|---|---|---|---|
| M1 (tool router / conversation) | `qwen3:0.6b` | `model-runtime/config.ts` `AI_M1_MODEL` default | 32K ctx, 4096 budget; on-demand resident |
| M3 (document classification) | `qwen3:1.7b` | `model-runtime/config.ts` `AI_M3_MODEL` default | On-demand, never simultaneous with M2 |
| RAG/OCR/etc. | qwen2.5:3b family | `.env.example` (`UOS_LLM_MODEL`) | **Not** the configured agent model |

The brief's "Qwen2.5 3B" is the RAG/embedding config, **not** the agent router.
The agent's configured model is **qwen3:0.6b (M1)**. The 1.7B community
benchmark numbers in the brief are external and unverified; this audit does not
claim them for CEJOS.

## 2. LLM invocations per request (actual code paths)

- **Conversation/RAG path** (`/api/bot/chat` → `streamCompletion`): **1** LLM
  call per request (streaming completion). Tool results are injected into the
  same call's context — no second model call to "decide" after a tool.
- **Agent pipeline** (`routeConversation`, M1 tool-calling adapter): **1** M1
  call per request when the pipeline is used (it is not wired to `/api/bot/chat`
  yet — Phase F explicitly deferred that).
- **No-tool requests:** today a tool-less RAG request still runs `buildPrompt`
  + `buildRequestContextEnvelope` + `streamCompletion` (1 LLM call). It does
  **not** invoke a separate tool-selection model (the router is deterministic,
  no LLM). **So a no-tool request already avoids a tool-selection inference** —
  but it does not skip the conversational LLM call, which is expected (that is
  the reply generator).
- **The router (`routeTools`) invokes no LLM.** It is deterministic
  domain+keyword ranking. Confirmed: no model call in discovery.

**Net: 1 LLM call per agent request today** (the M1 route-or-reply call), plus
0–1 streaming completion on the RAG path. No per-tool model round trips.

## 3. Backend tool executions per request

- **Exactly 1** `executeAgentTool` call per request today (the single
  `selectedTool`). No parallel fan-out; no sequential multi-tool chain.
- A request that "should" need 3 reads still issues them as **one** tool or
  needs the user to issue 3 requests. **This is the gap G5 (composite
  workflows) closes** — not a current cost, but a missed optimization.

## 4. Sequential vs parallel

Currently **fully sequential** (one tool, awaited). There is no
`Promise.all` fan-out in the chat path. Parallel independent reads are a
G6 addition, not existing behavior.

## 5. Tool definitions exposed per request

- **RAG path:** 0 tool definitions are sent to the model (the RAG completion
  has no tool-calling schema; tools are invoked deterministically by the route,
  not chosen by the model). The model only sees `buildPrompt` + the request
  context envelope + injected tool result.
- **Pipeline path (not wired to chat):** the governance-gated minimum set
  (Phase F) — 0–`maxTools` (≤8) eligible + request-relevant tools.
- **216 is never sent.** The model sees only the Phase F minimal manifest.

## 6. Prompt components + static token estimates (UNMEASURED — no tokenizer offline)

Static char-based estimate (~4 chars/token), **explicitly an estimate, not a
measured token count**:

| Component | Source | Static est. |
|---|---|---|
| System instructions (router) | `toolSystemPrompt` | 250–450 |
| Request context envelope | `buildRequestContextEnvelope` | 100–300 |
| Tool definitions (pipeline, 1–3 tools) | Phase F manifest | 100–350 |
| Current user message | `buildPrompt` | 20–100 |
| Conversation history (recent turns) | `buildPrompt` | 100–500 (unbounded replay today) |
| Tool result (injected) | route injects `safeToolData` | **large — see §8** |

**Biggest context sink = the raw tool result** (`JSON.stringify(safeToolData)`
injected whole). A 500-row roster/attendance result can be thousands of tokens.
G8 (result compression) targets this.

## 7. Conversation history sent per request

`buildPrompt(message, ctx, history, lang)` replays the recent conversation.
**No summarization/compression today** — G7/G8 add a compact summary + drop
unrelated old turns.

## 8. Tool-result sizes (the main cost)

Raw results are injected unmodified (`JSON.stringify`). No aggregation, no
DTO projection, no row cap in the injection. This is the #1 context-reduction
target. `sanitizeAgentPayload` redacts secrets/UUIDs but does not shrink.

## 9–10. Repeated user context / duplicated tool definitions

- The request context envelope is **rebuilt every request** (`buildRequestContextEnvelope`)
  — G7 adds a compact, reusable user-context reference (server-side, not a
  prompt payload) to avoid re-serializing full profile/authorization data.
- Tool definitions are built per request in the pipeline; the RAG path sends
  none. No duplication of a 216-item registry anywhere near the model.

## 11. Does the router invoke an LLM? **No** (deterministic).

## 12. Does a no-tool request trigger tool-selection inference? **No** — no
tool-selection model exists; the router is deterministic and only runs when a
tool is actually selected. The conversational LLM call still runs (by design).

## 13. Model output fed back through unnecessary reasoning? **No** — one
call, no loop. The M1 adapter returns a single ToolAction/reply; there is no
iterative plan-execute-reflect loop today (G4 complex-request path is a
future, bounded addition).

## 14. Operations that can be safely combined (G5 seed list)

From existing domain services (`tools/faculty/{attendance,marks,read-tools}`,
`tools/hod/*`): `attendance.get_class_summary`, `academics.get_class_dashboard`,
`timetable.get_user_schedule`, `students.get_authorized_class_overview`,
`resources.search_assigned_subject` — each bundles the 3–5 reads a user
commonly issues separately. Reads only; writes stay gated through the
existing draft/approval path.

## 15. Existing domain services to reuse (not duplicate)

`faculty/attendance.ts`, `faculty/marks.ts`, `faculty/read-tools.ts`,
`hod/read-tools.ts`, `hod/monitor-tools.ts` already return scoped,
sanitized results. The orchestrator calls these through `executeAgentTool` —
**never** raw SQL/HTTP.

## Execution accounting (G2)

No per-request model-call/token accounting exists. `agent_traces`
(`20270131000043`) captures lane/tool/latency/knowledge-match but **not** LLM
call count, token counts, or backend-op counts. G2 adds a lightweight
`RequestAccounting` record (in-memory + a thin extension to the audit table if
justified) capturing the brief's fields, with p50/p95/p99 aggregation and no
sensitive payload logging. **No new analytics DB/service** — it reuses the
existing audit table + an in-process aggregator.

## Unmeasured (marked, not invented)

Token counts, actual latency, RAM, and cache-hit behavior are **unmeasured**
(no tokenizer/Ollama offline). All figures above are static estimates with
stated assumptions; the G9 benchmark harness produces mocked, deterministic
numbers, and real inference remains a separately-authorized step.
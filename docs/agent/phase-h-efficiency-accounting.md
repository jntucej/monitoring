# CEJOS — Phase H Efficiency Accounting

**Date:** 2026-12-28 · **Method:** offline. Token/latency numbers are STATIC
ESTIMATES unless marked measured; no inference was run.

## What `request-accounting.ts` now captures (per request)

| Field | Purpose | Source |
|---|---|---|
| `requestId` | correlate the request | route |
| `userRef` (opaque) | user-level usage | auth (not PII-heavy) |
| `activeRole` | role-level patterns | auth |
| `domain` / `workflow` | workflow analytics | router/orchestrator |
| `requestType` | no_tool / deterministic / model_read / ambiguous / complex / write | router |
| `authorizedCandidateCount` | measure authorization filtering | eligibility set size |
| `relevantCandidateCount` | measure relevance filtering | relevance-filtered size |
| `toolsExposed` | context reduction | minimal manifest size |
| `selectedTool` | actual selection | Path C/D outcome |
| `llmInvocations` | verify zero-or-one policy | 0 (A/B) or 1 (C/D) |
| `modelId` | track actual model | config (qwen3:0.6b M1) |
| `inputTokensEst` / `outputTokensEst` / `cachedTokensEst` | inference cost | **static estimate** (provider counters when wired) |
| `backendOps` / `sequentialOps` / `parallelOps` | internal execution | orchestrator |
| `toolErrors` / `retries` | reliability | orchestrator |
| `orchestrationMs` / `responseMs` | latency | timers |
| `cacheHit` | cache behaviour | provider when available |
| `modelInferenceSkipped` | zero-LLM confirmation | Path A/B = true |

## Aggregation

In-process bounded buffer (last 5000) → p50/p95/p99 by user, role, domain,
workflow, request type, model, period. **No new analytics DB or service.**
Cross-replica aggregation is a tracked follow-up (C1-class).

## No sensitive data in accounting

Only request-level metadata + counts + durations. Never passwords, session
tokens, full tool payloads, or the user's complete profile/permission matrix.
`recordAgentTrace` (the durable sink) likewise stores only user_id / tool_name
/ tool_status.

## Before/after (target policy — NOT measured savings)

| Metric | Before Phase H | After (target) |
|---|---|---|
| LLM calls / deterministic workflow | 1 (route call) | **0** |
| LLM calls / language request | 1 | **≤ 1** (serialized, conc=1) |
| Simultaneous inferences | unbounded by design | **1** (global gate) |
| Tools exposed / request | role manifest (up to 8) | **request-relevant only (≤3)** |
| Tool result to model | raw `JSON.stringify` | compact `{count, sample}` DTO |
| Backend ops / composite read | N separate user requests | 1 request, bounded parallel reads |

**Actual token/latency/RAM savings are not claimed** — that requires authorized
inference under the single shared model. The figures above are architectural
targets and static estimates.
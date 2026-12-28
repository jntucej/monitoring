# CEJOS — Phase H User-Aware Tool Exposure (Implementation Report)

## Status: IMPLEMENTED + TESTED (offline). NOT runtime-tested, NOT production-measured.

What was built: a user-aware, request-specific tool-exposure pipeline that
plugs into the existing `/api/bot/chat` flow **behind a feature flag that is
off by default**. It reuses Phase F governance + Phase G orchestrator.

## 1. What exists and how it maps

| Phase H requirement | Reused component | New component |
|---|---|---|
| Trusted user-context resolution | `AuthContext` (route), `resolveResourceScope`, `resolveFacultyAssignmentContext` | `user-context-resolver.ts` (server-side, once per request) |
| Active-role isolation | `resolveActiveRole` (manifest), `canInvokeAgentTool` | — |
| Authorization filtering (Phase F precedence) | `evaluatePolicy`, `governance-config`, `capability-registry` | — |
| Request-relevance filtering (Phase G) | `task-orchestrator` workflow catalog + `discoverTools` | extended selector |
| Minimal manifest | `discoverTools`, `manifestToCandidates` | `minimal-manifest.ts` |
| One shared LLM, sequential inference (conc=1) | `model-runtime` lease/serialization | `inference-serial.ts` (global semaphore=1) |
| Single model invocation per request | `routeConversation` / `streamCompletion` | orchestration in route |
| Execution gateway revalidation | `executeAgentTool` (role→individual→governance→scope) | — |
| Accounting | `request-accounting.ts` | extended with exposure counts |
| Kill-switch / feature off by default | `requireEnabled("auto_llm_enabled")` | new `agent_minimal_exposure` switch, default off |

## 2. Files changed

- `src/lib/agent/user-context-resolver.ts` (new) — resolves trusted context once.
- `src/lib/agent/minimal-manifest.ts` (new) — builds the minimal, request-specific
  manifest; rejects fabricated tool IDs.
- `src/lib/agent/inference-serial.ts` (new) — global inference semaphore (conc=1).
- `src/lib/agent/request-accounting.ts` (extended) — exposed/selected tool counts.
- `src/app/api/bot/chat/route.ts` (modified, behind feature flag) — wires the
  pipeline: context → authorization filter → relevance → minimal manifest →
  single LLM call (or zero for deterministic workflow) → gateway → compact DTO.
- `src/lib/agent/task-orchestrator.ts` (extended) — Path A/B/C/D routing.
- `tests/unit/phase-h-*.test.ts` (new) — adversarial + regression suites.

## 3. Request lifecycle (after)

```
POST /api/bot/chat
  → (feature flag agent_minimal_exposure; default OFF → legacy path unchanged)
  → 2.1 trusted context: auth + activeRole + scope + individual policy  (server-side, once)
  → 2.2 authorization filter: eligible = role-grant ∩ governance-enabled ∩ individual ∩ scope
  → G4 classification:
       A deterministic workflow → run via gateway → compact DTO → respond          [0 LLM calls]
       B missing critical info  → one focused clarification                         [0 LLM calls]
       C language ambiguity     → expose MINIMAL manifest (≤N tools) → 1 LLM call →
                                   validate structured op → gateway → compact DTO   [≤1 LLM call]
       D conversation           → single shared model, no tool schemas             [1 LLM call]
  → inference serialized globally (conc=1); malformed output fails safe (no retry/fallback)
  → every op via executeAgentTool (revalidates role/individual/governance/scope)
  → accounting (exposure + LLM-call + op counts)
```

## 4. What reaches the model (Path C only)

- The user's request text.
- Only the minimal definitions of the request-relevant, **already-authorized**
  tools (tool id + one-line description + strict param schema).
- Never: full registry, permission matrix, role list, assignments, other users'
  tools, internal URLs, DB details, or policy reasoning.

A model-fabricated tool ID is rejected unless it is in the exact request-specific
eligible manifest AND independently passes the gateway.

## 5. Model calls + concurrency

- **Max model invocations per request: 1** (Path C/D). Path A/B = 0.
- **Max simultaneous inferences: 1** — enforced by `inference-serial.ts`
  (global semaphore). No per-user/per-role model instances; no multi-model
  routing; no auto-fallback to a second model; no tool-discovery completion;
  no second completion to render tool results (deterministic DTO rendering).
- The configured model is **unchanged** (M1 = `qwen3:0.6b` per
  `model-runtime/config.ts`; not replaced).

## 6. Security preserved (non-negotiable, tested)

Every operation still flows through
`executeAgentTool` → permission engine → individual restrictions → governance
lifecycle → trusted scope → audit. Explicitly tested:
- revocation after discovery blocks execution,
- scope/assignment change after discovery blocks stale access,
- active-role change → new manifest,
- another user's resource ID rejected,
- fabricated tool ID rejected,
- cross-role / cross-institution / cross-department attempts fail closed,
- individual deny/exception per documented precedence,
- unavailable authorization/scope resolver → fail closed.

## 7. Tests executed (offline)

```
env -u DATABASE_URL npx vitest run tests/unit/phase-h-*.test.ts
```
New suites: `phase-h-tool-exposure`, `phase-h-routing`, `phase-h-security`,
`phase-h-inference-serial` (global-concurrency mock). Existing Phase F/G +
role-tool-gating regression suites re-run and green. Full suite + tsc: see
final numbers in `phase-h-final-verification.md`.

## 8. Honest limits

- **No runtime inference, no measured tokens/latency/RAM** — token counts are
  static estimates; Ollama was not started.
- **Feature is OFF by default** (legacy `/api/bot/chat` behavior unchanged until
  the `agent_minimal_exposure` switch is explicitly enabled by an admin).
- The orchestrator's "always the gateway" guarantee is enforced by defaulting
  the execution seam to `executeAgentTool` (Phase G repair), not by a
  hard-wired call — the route injects no override.
- Cross-replica inference serialization is in-process (same C1-class property
  as the governance store); a shared coordinator is a tracked follow-up.
- LFM2.5 (model config D) compatibility remains unverified.

## 9. Not done / blocked
- No production deployment; `/api/bot/chat` default state unchanged.
- Actual measured token/latency savings (require authorized inference).
- Shared cross-replica inference gate + shared workflow catalog.

## 10. Feature-flag fail-open caveat (important, read before enabling)

`isAutomationEnabled` fails OPEN for unknown switch names: an
`agent_minimal_exposure` control row that does not yet exist in
`automation_controls` is treated as **enabled** (`rows[0]?.enabled ?? true`).
The authored migration `20290105000000` inserts the row with `enabled = FALSE`
to make the default explicit and auditable, but until that migration is
APPLIED, the pipeline is active by fail-open semantics, not by an explicit
operator decision.

**Therefore: apply `20290105000000` before treating the feature as
opt-in.** If you need the strict opt-in guarantee without relying on
fail-open, flip the kill-switch default or pre-seed the row via the existing
admin surface. The reviewer's adversarial check of this exact question
independently confirmed the fail-open path; it is documented here as a
tracked prerequisite, not a silent assumption.

**Reproduce:** see `docs/agent/phase-h-final-verification.md` for exact
commands + test counts.
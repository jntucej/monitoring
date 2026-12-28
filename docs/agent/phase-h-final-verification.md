# CEJOS — Phase H Final Verification

**Date:** 2026-12-28 · **Method:** offline TDD + static trace. No Ollama, no
inference, no services started. `/api/bot/chat` default state unchanged.

## What is verified by which level of evidence

| Level | Meaning |
|---|---|
| IMPLEMENTED | code exists in the tree |
| TESTED | a test that exercises it actually ran and passed |
| VERIFIED | TESTED + full regression + independent trace of the changed code |
| PARTIAL | implemented, tested, but with documented gaps |

## Acceptance criteria (§12)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | User context resolved from trusted authentication | VERIFIED | `user-context-resolver.ts` + `phase-h-pipeline` tests; identity/role/scope come from `auth` + `postgresScopeReader`, never from the body |
| 2 | Active-role isolation | VERIFIED | `resolveActiveRole` (no merge); `phase-h-tool-exposure` "multi-role sees only active role" test |
| 3 | Individual assignment differences affect exposure | VERIFIED | `phase-h-tool-exposure` "two faculty users, different assignments, different eligible sets" |
| 4 | Authorization before relevance | VERIFIED | `request-pipeline.ts`: `computeEligibleTools` (L1–L8 precedence) runs before `routeRequest`'s relevance filter |
| 5 | Only relevant, authorized schemas reach the model | VERIFIED | `buildMinimalManifest(eligible, relevantSet)` — a manifest entry must be in BOTH sets; test "never includes a tool not in the eligible set" |
| 6 | No complete registry/permission matrix reaches the model | VERIFIED | manifest = `{name, description, parameters}` only, ≤ `maxTools` (3); `phase-h-tool-exposure` "minimal manifest contents" |
| 7 | Known workflows execute without inference | VERIFIED | Path A → `orchestrate` → gateway; `phase-h-pipeline` "Path A … ZERO LLM calls", converse mock call count = 0 |
| 8 | Genuine interpretation uses ≤ 1 model call | VERIFIED | Path C: one `converse` call inside `inferenceGate.run`; `phase-h-pipeline` "Path C … exactly one model call" |
| 9 | Global inference concurrency never exceeds 1 | VERIFIED | `inference-serial.ts` semaphore=1; `phase-h-inference-serial` "never runs more than one inference at a time under load of 20" (mock boundary) |
| 10 | Tool results rendered without another model call | VERIFIED | Path A/C return compact DTOs / tool result directly; no second completion in `request-pipeline.ts` (trace) |
| 11 | Every operation passes through the existing gateway | VERIFIED | orchestrator seam defaults to `executeAgentTool` (`resolveExecute`); `phase-h-security` tests |
| 12 | Revoked/stale permissions block execution | VERIFIED | `phase-h-security` "revoked individual restriction blocks execution"; gateway re-runs all checks per op |
| 13 | Feature disabled by default | VERIFIED + migration | `agent_minimal_exposure` switch; `validate-body-u5` legacy test runs the RAG path with the switch mocked off; authored migration `20290105000000` (NOT executed) makes the default explicit in `automation_controls` |
| 14 | Full offline regression + TypeScript pass | VERIFIED | `npx tsc --noEmit` clean; `env -u DATABASE_URL npx vitest run` → **2193 passed / 5 skipped / 0 failed** |

## Actual files changed (Phase H)

| File | Kind | Role |
|---|---|---|
| `src/lib/agent/user-context-resolver.ts` | new | trusted context resolution (2.1) |
| `src/lib/agent/request-routing.ts` | new | 4-path deterministic routing (2.3/§3) |
| `src/lib/agent/minimal-manifest.ts` | new | minimal manifest builder + fabricated-ID rejection (§4) |
| `src/lib/agent/inference-serial.ts` | new | global inference gate, concurrency=1 (§5) |
| `src/lib/agent/request-pipeline.ts` | new | integrated pipeline the route calls (§2/§3) |
| `src/lib/agent/task-orchestrator.ts` | modified | `isCompositeCoverable` + `executeOverride` seam |
| `src/lib/agent/request-accounting.ts` | modified | +authorizedCandidateCount / relevantCandidateCount / selectedToolCount (§8) |
| `src/app/api/bot/chat/route.ts` | modified | feature-flagged pipeline branch; legacy path untouched when flag off |
| `database/migrations/20290105000000_agent_minimal_exposure_switch.sql` | new (authored, NOT executed) | default-OFF switch row |
| `tests/unit/phase-h-{tool-exposure,inference-serial,security,pipeline}.test.ts` | new | §9 requirements (30 tests) |
| `tests/unit/validate-body-u5.test.ts` | modified | kill-switch mock extended with `isAutomationEnabled` (feature off → legacy path) |
| `docs/agent/phase-h-*.md` (5 files) | new | §10 deliverables |

## Before/after request flow

**Before (legacy RAG path, unchanged):**
`POST /api/bot/chat` → kill-switch `auto_llm_enabled` → body validation →
`buildPrompt` + request-context envelope → optional single explicit
`body.tool` via `executeAgentTool` → `streamCompletion` (1 LLM call) → SSE.

**After (feature ON):**
`POST /api/bot/chat` → kill-switch → **`agent_minimal_exposure` check** →
`runAgentPipeline`: trusted context → authorization filter (eligible set) →
route A/B/C/D → A: workflow via gateway (0 LLM) · B: clarification (0 LLM) ·
C: minimal manifest → 1 serialized LLM call → gateway revalidation → compact
DTO · D: 1 LLM, no tools → deterministic JSON response.
**After (feature OFF, default):** identical to "Before".

## Actual LLM calls / request; simultaneous inferences

- Path A/B: **0** · Path C/D: **1** (max 1 per request, ever — no
  discovery-then-select-then-summarize loop).
- Simultaneous inferences: **1** (global `inferenceGate`).

## Tests executed (offline, mocked model boundary)

```
env -u DATABASE_URL npx vitest run
→ 2193 passed | 5 skipped | 0 failed   (tsc clean)
env -u DATABASE_URL npx vitest run tests/unit/phase-h-*.test.ts
→ 30 new Phase H tests, all passing
```

## Security findings and repairs (independent review, commit `84c768e34`)

An independent adversarial reviewer (read-only) returned DEFECT_FOUND: no
authorization bypass in any of the 9 invariants (F3/F5/F6/F7/F9 verified),
but 4 defects requiring repair. All repaired in `84c768e34`:

| Finding | Severity | Repair |
|---|---|---|
| **F1** feature flag fails OPEN pre-migration (pipeline ON for all chat traffic before `20290105000000` runs) | HIGH | New `isFeatureEnabled()` in `kill-switch.ts` — fails **closed** for unknown control names; route now uses it. Kill-switch forward-compat (`isAutomationEnabled` fail-open) preserved. |
| **F4** inference-gate counter drift + zombie execution on aborted requests | MEDIUM | Pre-abort rejects without touching the chain; abort-while-waiting re-checked at slot time (task body never runs); counter settled exactly once. 3 new tests. |
| **F6b** Phase H branch returned `toolResult`/`workflow` payloads un-sanitized | MEDIUM | Both branches now run `sanitizeAgentPayload` before returning, matching the legacy path. |
| **F1b** regression test mocked the flag off, masking the real default | MEDIUM | `validate-body-u5` mock now includes `isFeatureEnabled → false`, so the legacy-path regression exercises the true flag-off behavior. |

**Also noted (accepted by design, documented):** F2 — the
`executeOverride` seam is public but the production route injects nothing,
so every op still defaults to `executeAgentTool` (the Phase G gateway-default
seam). Tracked as test-only; no production bypass.

## Tests executed (offline, mocked model boundary)

```
env -u DATABASE_URL npx vitest run
→ 2198 passed | 5 skipped | 0 failed   (tsc clean)
env -u DATABASE_URL npx vitest run tests/unit/phase-h-*.test.ts
→ 34 Phase H tests total (13 exposure + 11 serial + 5 security + 5 pipeline)
```

The reviewer independently re-ran the Phase H suites: 29/29 passed pre-repair;
post-repair counts above include the 5 new F4/F1b regression tests.

## Skipped / blocked / not implemented (honest)

1. **No runtime test, no measured tokens/latency/RAM** — Ollama not started
   (boundary §11). All token figures are static estimates, labelled as such.
2. **Cross-replica inference serialization** — `inferenceGate` is
   in-process (C1-class, tracked with the governance store).
3. **Switch migration not executed** — authored
   (`20290105000000`); applying it is a DB step outside this phase.
   Until applied, unknown-switch-name semantics = **fail-open**, i.e. the
   pipeline would be active without an explicit row; the migration closes
   that gap. This is the one item that must land **before** anyone turns
   the flag on.
4. **Path C model output** — the `converse` seam is wired to
   `createAiRuntime().routeConversation`; the M1 tool-selection response
   quality on the actual model is unverified (needs authorized inference,
   §G9 model-eval configs A–D).
5. **Gate Monitor, OmniRoute, new services, model replacement**: not done,
   not attempted.

**Reproduce:** `env -u DATABASE_URL npx vitest run` +
`npx tsc --noEmit` (both clean at this commit).
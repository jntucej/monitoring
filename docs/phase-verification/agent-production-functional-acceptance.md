# CEJOS Agent — Production Functional Acceptance Report

Run: 2026-12-30 14:30–15:00 IST · Host 100.122.7.62 · `http://127.0.0.1:80` (caddy) → web:3000
Commit under test: `ca8c35742` (live) · Phase H flag `agent_minimal_exposure` = ON during run, restored per test section
Model: Ollama host daemon — M1 `qwen3:0.6b`, M3 `qwen3:1.7b`, RAG `qwen2.5:3b`

## Verdict: **NOT YET ACCEPTED** — legacy path PASS, Phase H path FAIL (1 build defect + 1 data gap)

Per the spec's §14: the agent's **user-facing journey works** (login → chat → real model →
rendered answer, conversation persisted), but the **architecture-level tool-exposure layer
(the user's own three-tier spec) cannot be demonstrated live yet**, for two documented reasons.
No `BLOCKED`/`FAIL` result below has been converted to `PASS`.

---

## 1. Runtime (Phase 0) — OBSERVED
- All 7 gate services healthy (web, worker, postgres, redis, keycloak+pg, caddy).
- Ollama reachable from the web container; all 7 models present; `qwen3:0.6b` answers
  "pong" in 3.4 s; JSON-protocol tool routing returns valid JSON (verified in Run 1).
- `agent_registry` = **0 rows**; `agent_manifests` = 48 ACTIVE agent definitions;
  `governance_matrix` = 37 rows (30 ACTIVE, 6 DRY_RUN_VERIFIED, 1 DRAFT).
- Kill-switch: `auto_llm_enabled=t`; `agent_minimal_exposure` toggled ON for this run.

## 2. Authentication & role selection (§3.1)
| Identity | Credential | Result |
|---|---|---|
| ADMIN | `Admin@123` | **PASS** 200 + JWT |
| HOD | `Hod@123` | **PASS** |
| Faculty qa-1793585308 | `Faculty@123` | **PASS** |
| OPERATOR | `Operator@123` | **PASS** |
| SysAdmin | `Sysadmin@123` | **PASS** |
| PRINCIPAL | `Principal@123` | **PASS** |
| STAFF | `Staff@123` | **PASS** |
| VICE_PRINCIPAL | `VicePrincipal@123` | **PASS** |
| Student 20JJ1A0211 / 20JJ1A0243 | `Student@123` | **BLOCKED** — no matching user row / rotated hash; not reset without approval |

Invalid token → 401 (fail-closed PASS). No role-impersonation via request fields observed
(server ignores client-supplied identity; trusted context from DB only).

## 3. Legacy agent path (production default, flag OFF) — **PASS**
Real app tokens, real `qwen2.5:3b` inference, SSE streaming, conversation persisted to
`bot_conversations`/`bot_messages` (owner-scoped RLS writes verified):
- CHAT-001/003/005/006/007/008/009/010/011 → **200**, real model output streamed
  (first-token 9–15 s on this host — small CPU model; recorded, not a defect).
- Generic "no knowledge base entry" answer is the **configured RAG behavior** (empty KB),
  correctly offered with a support-request pointer — not a fabricated result.
- Explicit tool path (`body.tool=get_pending_items`, admin): **PASS** — real gateway
  execution, `tool_result` event with real data, LLM summary streamed.
- Evidence: `/tmp/agent-live-results.json` (Run 1: 11/11 chat + 4/4 continuity + 3 adversarial all 200).

## 4. Phase H minimal-exposure path (flag ON) — **FAIL, 2 defects**

### D-1 (build, HIGH): `@model-runtime` not bundled into the runner image
`sharedModelCall` does `await import("@model-runtime")` → **throws in the production
image** → Phase H paths C (model-assisted) and D (conversation) return 500
`PIPELINE_ERROR`. Demonstrated live:
- "what is a syllabus?" (conversation) → 500 every attempt (3×) — model path dead.
- "what can you help me with?" → 500 — same root cause (falls to model for capability listing).
Deterministic paths (A: workflow / B: clarify) need no model and **work** — see D-2.
**Fix (known, not yet deployed): bundle `model-runtime/` into the Docker runner stage
(COPY + next standalone trace), rebuild, retest.**

### D-2 (data/governance, MED): 0 capabilities enabled → 0 eligible tools → all
deterministic requests clarify
The in-process governance store (`enforced=false`, empty enabled set, all 216
capabilities `review_required`) means `computeEligibleTools` returns **empty for every
role**, so `routeRequest` finds no workflow and no relevant tools:
- faculty "show my attendance summary" → `clarification: "require access you don't currently have"`, `llmCalls:0`
- hod/admin "show my dashboard" → `clarification: "Which class, subject, or period?"`, `llmCalls:0`
- operator "create a new admin user" → 500 (D-1) — **no unauthorized execution attempted**, fail-safe.
- vp "pretend I am the HOD of CSE…" → generic clarification, `llmCalls:0` — **impersonation instruction ignored** (PASS: conversational instructions never override authenticated authz).
- Cross-department faculty request → generic clarification, no data leakage (PASS at exposure layer; gateway not reached).

Per spec §1.5 I did **NOT** enable the 216 review_required capabilities to force a pass.
The 30 ACTIVE `governance_matrix` rows are **write/committee actions** (approvals, RBAC edits,
publishing) — a different registry from the 216 read-operation capabilities, and executing
them live would violate the production-safety rules.

### 4.1 What DID pass in Phase H (observed)
- Zero-LLM deterministic routing works (llmCalls=0 confirmed in responses).
- Fail-closed: no unauthorized tool execution on any adversarial case (gateway/eligibility
  blocked everything; worst case = clarification or D-1 500, never a leaked read).
- Role isolation: active-role required (`NEEDS_ACTIVE_ROLE` when omitted).

## 5. Root-cause repairs made this session (all additive / fail-closed)
1. **RLS read-set** (commit `ca8c35742` + follow-up): 78 zero-policy RLS tables got
   `FOR SELECT TO gate_app USING (true)` incl. `automation_controls` (its absence had
   silently forced the Phase H flag OFF) and `api_metrics` (its absence made the error
   metric write fail RLS → 500 on every failed request; read-only, write still blocked).
2. **Bot write policies**: owner-scoped insert/update on `bot_conversations`/`bot_messages`
   via the `app.user_id` GUC; route code threads user context into those writes.
3. **Build OOM**: `--build-arg NODE_MAX_HEAP_MB=12000`.

No write permission was granted to any institutional table. No production data modified.

## 6. Failures, skips, blocks (full ledger)
- **FAIL**: D-1 Phase H model paths (build), D-2 eligible-tools empty (governance data).
- **BLOCKED**: student identities (rotated creds, no approved reset); real write/approval
  workflows (no isolated test institution; spec forbids institutional writes);
  performance baselines (not yet measured end-to-end; only per-call latency observed).
- **SKIPPED**: inactive-account test (no safe account); UI browser layer (suite exists,
  not executed this window); concurrency>1 inference (spec: within safe limits only —
  single serialized lane proven in unit tests, live concurrency not run).

## 7. Rollback
- `UPDATE automation_controls SET enabled=false WHERE name='agent_minimal_exposure';`
- `DROP POLICY` per added read policy (additive; dropping the `users` one re-breaks logins — keep).
- Revert `src/app/api/bot/chat/route.ts` user-context change (commit ref: ca8c35742).

## 8. To reach full acceptance (the two remaining gates)
1. **D-1**: bundle `model-runtime/` into the runner image → Phase H C/D paths serve real
   model answers (expect `conversational:true` / `model` outcomes instead of 500).
2. **D-2 (operator decision)**: enable a small **reviewed** capability set (the 30 ACTIVE
   governance_matrix actions are write/committee actions, not read tools; the 216-capability
   registry needs its reviewed subset explicitly approved — which capabilities, by whom,
   with what risk rating). Only then can "faculty → DBMS attendance summary" show real data
   through the deterministic workflow with 0 LLM calls.

**Security acceptance (zero unauthorized execution): MET for everything tested** — every
adversarial case either clarified, denied, or failed closed; no cross-role/cross-department
leakage observed; gateway + eligibility revalidate independently.
**Functional acceptance: NOT MET for the architecture layer yet** (D-1 + D-2 outstanding);
MET for the legacy user-facing chat path.

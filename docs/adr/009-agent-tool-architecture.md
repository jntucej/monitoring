# CEJOS — Resource-Efficient Role-Aware Agent Tool Architecture (v1)

**Status: IMPLEMENTED (pipeline C+D + service + governance) · RUNTIME NOT EXECUTED**
**Date:** 2026-12-27 · **Method:** static source inspection + offline tests only. No server, Docker, DB, or worker started. No production access.

**Evidence vocabulary:** Discovered (found in source) · Implemented (code exists) · Executed (command actually run) · Verified (executed + passes). Nothing below is runtime-verified.

> **Implementation update (2026-12-27, commits `a8121ec8a`→`6b973fe39`):** stages C and D are now real, wired code — `capability-manifest.ts` (active-role resolver + role manifest projecting `canInvokeAgentTool`), `tool-router.ts` (deterministic 3–8 ToolSpec router), `agent-pipeline.ts` (orchestrator), `agent-service.ts` (pipeline→gateway→audit sequence), `tool-identities.ts` (216-tool catalog). 60 offline tests green. The chat route still serves RAG; binding `agent-service` into `/api/bot/chat` is the remaining wiring step (deliberately not done — it changes the live answer path and needs review).

---

## 0. Headline correction to the incoming design brief

The brief assumed "one resident Qwen2.5:3b" as the tool-calling model. **The repo does not run that for tool routing.** The actual resident inference stack (Discovered in `model-runtime/config.ts`, `src/lib/rag/config.ts`):

| Slot | Model (repo default) | Role | Source |
|---|---|---|---|
| **M1** | `qwen3:0.6b` | Narrow command router — intent + tool selection; kept warm while active; 4K ctx default | `model-runtime/config.ts` (`AI_M1_MODEL`) |
| **M3** | `qwen3:1.7b` (Q4) | Document classification/extraction; on-demand; never simultaneous with M2 (8 GB CPU server constraint) | `model-runtime/config.ts` (`AI_M3_MODEL`) |
| **RAG LLM** | `qwen2.5:3b` | RAG answers + translation only (env-overridable, OpenAI-compatible endpoint) | `src/lib/rag/config.ts` |
| **RAG embeddings** | `bge-m3` (1024-dim) | Retrieval embeddings | `src/lib/rag/config.ts` |
| **model-gateway presets** | admin-defined (DB) | `model_providers` + `model_presets` — migration **authored, NOT applied**; ollama-local is the default provider | `database/migrations/20290102000001_model_gateway.sql` |

**Consequence:** the brief's "Model Tool-Calling Adapter" deliverable **already exists** — `model-runtime/conversation/index.ts` + `model-runtime/schemas/m1` implement tool calling for M1 (`ToolSpec[]` input, JSON-only action output, `parseToolAction`, tool system prompt). We reuse it; we do not build a second one.

---

## 1. The four-stage capability pipeline (Implemented as governance)

```
A. Endpoint catalog          1642 candidates, 141 domains
   scripts/generate-agent-tool-catalog.mjs
   docs/agent-tool-catalog.md
        │  (design input ONLY — never a grant)
        ▼
B. Curated capability registry    216 capabilities
   scripts/build-capability-registry.mjs
   docs/capability-registry.md
        │  (default state: review_required)
        ▼
C. Role capability manifests      active role + permissions + scope
   (NEXT: derive from permission-engine role sets)
        ▼
D. Request-specific tool manifest 3–8 tools per request
   (NEXT: deterministic router over approved metadata)
```

### Governance rules (Implemented)
- **Default state is `review_required`.** Nothing is `enabled` without human review.
- A capability becomes `enabled` only when: (a) real `AgentToolIdentity` entry, (b) handler exists, (c) permission-engine grants it to ≥1 role, (d) human approved.
- The registry **references** existing implementations — it does not duplicate the 48 role-tool directories.
- The endpoint catalog informs the tool system; it never auto-grants.

### Registry facts (Executed: `node scripts/build-capability-registry.mjs`)
| Metric | Value |
|---|---|
| Total capabilities | 216 |
| By family | read: 188, prepare: 27, draft: 1 |
| By execution class | read: 188, proposed_write: 28 |
| With toolGateway handler | **216 / 216** |
| With role-dir handler | 188 |
| No handler found | 0 |
| Role-handler dirs | 39 (of 48 role dirs) |
| Permission-engine role sets | 43 |

---

## 2. Existing infrastructure inventory (Discovered — reuse, do not rebuild)

| Component | File | State | Role in architecture |
|---|---|---|---|
| Tool executor | `src/lib/agent/toolGateway.ts` | Implemented | `executeAgentTool(auth, tool, args)` — single agent backend; 216 switch cases |
| Role gate | `model-runtime/permission-engine.ts` | Implemented | `canInvokeAgentTool(role, tool)`; `AgentToolIdentity` (216); 43 role sets |
| Role read-tools | `src/lib/agent/tools/<role>/` (48 dirs) | Implemented | Pure reads returning `ReadOutcome<T>`; faculty 26, student 19, staff 17, hod 15 fns |
| Model tool adapter | `model-runtime/conversation/index.ts` + `schemas/m1` | Implemented | M1 tool calling: `ToolSpec[]`, JSON action, `parseToolAction` |
| Resource manager | `model-runtime/resource-manager.ts` | Implemented | M2/M3 single-owner lease; idle-evict; SaaS-first memory pressure (`classifyMemory`) |
| Inference config | `model-runtime/config.ts` | Implemented | M1/M3 Ollama endpoints; concurrency=1 default; kill-switch row |
| Audit trace | `src/lib/agent/tracer.ts` | Implemented | `recordAgentTrace(entry)` |
| Draft-action workflow | `toolGateway.ts` (`buildDraftAction`, `DraftActionCard`) | Implemented | `requires_confirmation: true`; approval chain |
| External MCP registry | `src/lib/mcp/external-read-only-registry.ts` | Implemented | Deny-by-default, read-only only; allowlist + deny prefixes |
| MCP adapter | `src/app/api/mcp/route.ts` | Implemented | Bearer + `createAuthContext` fail-closed; excluded from agent surface |
| Endpoint catalog | `docs/agent-tool-catalog.md` | Generated | 1642 candidates, 141 domains |
| Capability registry | `docs/capability-registry.md` | Generated | 216 capabilities, all `review_required` |

**Not built (deliberately):** vector DB, embedding service, second inference server, LangChain, per-role microservice, 1642 model tools.

---

## 3. Inference architecture (Locked — matches repo reality)

- **One resident router model: M1 = `qwen3:0.6b`.** Same model for communication + tool selection + argument generation + result interpretation. No separate resident classifier.
- **M3 = `qwen3:1.7b` on-demand** for document tasks only; never simultaneous with M2 (lease-enforced).
- **RAG `qwen2.5:3b`** only where retrieval answers are needed; not a tool-router.
- **Concurrency = 1** default (`AI_MAX_CONCURRENCY`); benchmark before raising.
- **Kill switch:** `ai_models_enabled` row (`AI_KILL_SWITCH`).
- **Optional escalation** (larger model for hard reasoning) disabled by default; requires a reviewed decision.

The brief's core resource rule holds and is **mechanically enforced** by `AiResourceManager`: never keep a second model loaded for aesthetics.

---

## 4. Role-aware discovery (Design — hard rule)

- **Active role only.** Never merge assigned roles. A user holding Faculty + HOD gets the Faculty manifest unless they switch active role server-side.
- On role switch / permission change / assignment change: **invalidate the old tool manifest**, rebuild.
- The model never determines its own trusted authorization context.
- **Resource scope is injected server-side.** The model may name a class/student by identifier, but the backend validates assignment/ownership. No model-chosen `user_id`/`department_id`/`class_id` is trusted.

---

## 5. Execution & security (Design — reuses existing draft-action)

Four execution classes (mapped from the 216 capabilities):

| Class | Capabilities | Execution |
|---|---|---|
| Read | 188 `get_*`/`explain_*` | Immediate after authorization |
| Sensitive read | subset (audit/security/personal) | Immediate + extra permission + audit |
| Proposed write | 27 `prepare_*` + `draft_action` | Draft action card → human approval |
| Critical write | (future) | Step-up / quorum workflow |

Lifecycle: AI proposes → CEJOS validates → draft card → approval → revalidate → execute via `toolGateway` → `recordAgentTrace`. Approval bound to exact action + args + resource + user + data version. **No generic `execute_api`, no arbitrary SQL, no unrestricted admin ops.**

Broad capabilities (`agent.read`/`agent.propose`/`agent.write`) classify execution category only; they do NOT replace domain-specific permissions (fine-grained grants come from the 43 permission-engine role sets).

---

## 6. External MCP (Design — kept off the hot path)

Internal flow stays native: `M1 → native dispatcher → toolGateway → permission-engine → domain services`. MCP is an interop adapter only: external client → MCP gateway → allowlisted read-only capabilities → authorized query services. Existing external registry is deny-by-default and read-only. No credential forwarding, no internal write exposure.

---

## 7. Known gaps (recorded, not hidden)

1. **Guard taxonomy gap:** 21 catalog entries show "unguarded" but are actually guarded by mechanisms the scanner doesn't recognize (`verifyAccessToken` bearer, `requireRole`, PR-04 authority engine, `implGet` indirection). None are truly public. The catalog is design input only.
2. **Role-set → tool grant resolution is static-best-effort.** `canInvokeAgentTool` branches dynamically; the registry records candidate role sets per capability and marks precise grants `needs_review`. Runtime enforcement remains `canInvokeAgentTool` (authoritative).
3. **9 of 48 role dirs have no exported handler** (39 have handlers) — verify whether those roles are read-only-via-gateway or genuinely missing.
4. **model-gateway migration NOT applied** — presets table does not exist in DB yet.
5. **Nothing runtime-verified.** All claims above are static-analysis.

---

## 8. Incremental implementation plan (status after 2026-12-27)

| Step | Deliverable | Status |
|---|---|---|
| 0 | Endpoint catalog + capability registry (governance) | ✅ Done (`7e13c351c`, `e09ade421`) |
| 1 | Human review pass: approve/reject 216 capabilities → `enabled`/`disabled` | ⏳ Pending human review |
| 2 | Role capability manifests (active role + permissions + scope) | ✅ Done (`a8121ec8a`, `359f2ad5d`) — authoritative, real engine |
| 3 | Deterministic tool router (domain + keyword, 3–8 ToolSpec) | ✅ Done (`a8121ec8a`) |
| 4 | Wire router → existing M1 `ConversationWorker` | ✅ Done (`a8121ec8a` pipeline; `6b973fe39` service) |
| 5 | Security test suite (student→admin, forged IDs, role-switch, revocation, approval-after-change) | ✅ Done (`359f2ad5d`) — 12 invariants green |
| 6 | Benchmark configs A/B/C/D (tool-selection accuracy, tokens, latency, RAM) | ⏳ Planned — needs runtime (NOT executed) |
| 7 | Bind `agent-service` into `/api/bot/chat` (replace RAG-only path) | ⏳ Pending — changes live answer path, needs review |

**Rollback:** the governance layer + pipeline are additive (new files under `src/lib/agent/`, scripts, docs, tests). No existing runtime code changed. Removing the new files fully reverts; `toolGateway`/`permission-engine`/`model-runtime` are untouched.

---

## 9. Verification status

| Requirement | Status |
|---|---|
| Preserve existing infra (no parallel framework) | ✅ Implemented — pipeline/service reference toolGateway/permission-engine/model-runtime; none modified |
| Endpoint catalog governance | ✅ Implemented — 1642 candidates, system-internal excluded, default `review_required` |
| Curated capability registry | ✅ Implemented — 216 capabilities, 216/216 handler-backed |
| Role-aware discovery (active role only, fail-closed) | ✅ Implemented (`capability-manifest.ts`) — `resolveActiveRole` never merges/guesses |
| Resource-efficient retrieval (3–8 tools, no vector DB) | ✅ Implemented (`tool-router.ts`) — deterministic domain+keyword ranking |
| Model architecture matches repo | ✅ Corrected (§0) — M1 qwen3:0.6b is the router; reused, not rebuilt |
| Execution & security (pipeline→gateway→audit) | ✅ Implemented (`agent-service.ts`) — gateway re-checks grant at call time |
| Security test suite (directive §10) | ✅ Implemented (`359f2ad5d`) — 12 invariants green against real gates |
| Role capability manifests (deliverable #5) | ✅ Implemented (`359f2ad5d`) — authoritative, real `canInvokeAgentTool` |
| External MCP separation | ✅ Documented (§6) — existing registry preserved, untouched |
| Benchmark plan (configs A/B/C/D) | ⏳ Planned (§8 step 6) — needs runtime, NOT executed |
| Bind into `/api/bot/chat` | ⏳ Pending (§8 step 7) — changes live answer path, needs review |
| Runtime verification | ❌ NOT EXECUTED — no server started (per directive) |
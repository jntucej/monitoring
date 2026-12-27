# CEJOS — AI Console & Agent Command Center: Pre-Integration Investigation

**Status: INVESTIGATION COMPLETE — NO IMPLEMENTATION PERFORMED.**
Read-only source inspection + existing offline tests only. No merges, no code/schema changes, no service starts, no production access.

Evidence vocabulary: **Discovered** (found in source) · **Implemented** (code exists) · **Executed** (command actually run) · **Verified** (executed + passes). Anything without Executed/Verified is static-analysis only.

---

## 0. Headline finding

There are **not two** AI consoles. There are **three overlapping surfaces** plus a **parallel Python orchestration stack** (`universityos/`) and an **external AUTOPILOT Rust service that is not in this repo**. They do **not** share one source of truth, and several displayed metrics have **no authoritative backend signal at all**.

| Surface | Route | Backing | Real? |
|---|---|---|---|
| AI Agent Command Center (ACC) | `/sysadmin/agent-command-center` | 7 tabs over sysadmin/admin APIs | Mostly real; 1 misleading KPI |
| AI Console / Control Plane | `/sysadmin/ai` | `/api/sysadmin/state` + `/api/config/catalog` | Real data; 2 fabrications + dead buttons |
| Control Studio | `/sysadmin/control-studio` | `/api/agent/manifests`, `/api/autopilot/waves`, `/api/omniroute/usage`, `/api/policy/verification-runs` | Real readers, but **usage ledger is never written** |
| CEJOS Studio (2nd ControlStudio) | `/sysadmin/cejos/studio/*` | `src/components/cejos/studio/ControlStudio.tsx` (109 KB) | **Orphaned duplicate** of Control Studio |

---

## 1. Architecture & ownership (Phase 1.1)

### 1.1 Intended responsibility today

- `/sysadmin/agent-command-center/page.tsx` — "unified AI Agent Command Center", 7 tabs: Overview, Approvals & Guardrails, Traces & @agent, Knowledge Base, Infra & Tools, AUTOPILOT, Telegram Gateway. Gated `sysadmin|admin`.
- `/sysadmin/ai/page.tsx` — "sectioned AI & Control Plane (secondary view)", 8 sections over `/api/sysadmin/state` + `/api/config/catalog`. Gated by layout (`isConsolidated` includes `/sysadmin/ai`).
- `/sysadmin/control-studio/page.tsx` — "Autonomous Campus Control Studio", 6 views over the closed-loop kernel. **Not mentioned in either console; not in the IA manifest.**

### 1.2 Do they control the same backend systems? Partially — no shared state.

- ACC reads: `/api/sysadmin/{actions,automation-controls,agent-traces,forecasts,infrastructure,redis-worker}`, `/api/admin/{kb/documents,jobs/overview,scheduled-jobs,platform/*}`, `/api/bot/telegram-*`, and proxies `/api/sysadmin/autopilot` (→ external Rust service on `127.0.0.1:8401`).
- `/sysadmin/ai` reads: `/api/sysadmin/state` (domain_outbox, llm_circuit_state, integration_adapters, runtime profiles) + `/api/config/catalog`.
- **Overlap**: both show LLM-circuit state (ACC via infra tab, `/sysadmin/ai` via its own hook) and outbox/telemetry. **Neither shares code** — two independent polling hooks (`useControlPlaneData` 30 s poll; each ACC tab fetches on mount + `refreshSignal`).
- **Duplicated features**: LLM circuit, outbox/DLQ, infra telemetry, AUTOPILOT visibility (ACC tab 6 vs Control Studio wave orchestrator).
- **Missing from each**: ACC has no kernel/regulations/topology; `/sysadmin/ai` has no approvals, traces, KB, or Telegram.

### 1.3 Single source of truth? No.

- Agent state lives in **five disconnected places**: `agent_traces` table, `agent_manifests` table (48 seeded manifests), `operator_actions` table, AUTOPILOT's external `autopilot_runtime` DB, and `universityos/` Python services (own DB expectations). None is authoritative for "agent status".
- **No agent lifecycle service exists**: there is no start/stop/pause/resume/terminate API for agents anywhere in `src/`. The manifests are declarative rows; nothing executes them from the consoles.

### 1.4 Legacy to retire rather than integrate

- `src/components/cejos/studio/ControlStudio.tsx` (109 KB) — orphaned duplicate of the 24 KB `src/components/sysadmin/control-studio/ControlStudio.tsx` (the page imports the latter). The `cejos/studio/*` pages import the 109 KB one — **two live implementations of the same studio** under different routes.
- `src/components/admin/AdminControlPlane.jsx` — legacy, not referenced by any current page (verify before removal).
- `OrphanPanels.tsx` — imports `AgentCommandCenter` but is rendered nowhere (0 hits in `src/app`).

### 1.5 Can they be unified? Yes — but the blocker is backend, not frontend.

Both consoles could sit on one control-plane layer **if** a single agent-state/telemetry service existed. Today unifying the UI would just merge two views over the same five disjoint stores. See §6 for the target design.

---

## 2. Actual AI agent infrastructure (Phase 1.2)

### 2.1 What exists (Discovered + implemented)

| Concern | Reality | Evidence |
|---|---|---|
| Agent registry (declarative) | `public.agent_manifests` — 48 manifests seeded across 8 divisions | `database/migrations/20271230000004_agent_manifests_seed.sql`; read by `src/app/api/agent/manifests/route.ts` |
| Agent registry (second, unused) | `public.agent_registry` (universityos_core) — **0 references in `src/`** | `database/migrations/20270203000000_universityos_core.sql:84`; grep `agent_registry` in src = 0 |
| Agent execution | **None from the consoles.** No start/stop/pause/resume/terminate API exists. Manifests are rows nothing executes. | grep for lifecycle verbs across `src/app/api` = none |
| Traces | `public.agent_traces` — written by `src/lib/agent/tracer.ts` (lanes chat/tool/ocr/classifier/bot) and worker closed-loop job | `database/migrations/20270131000043_agent_traces.sql`; `worker/index.mjs:344-366` |
| Tool execution | `src/lib/agent/toolGateway.ts` + 48 role tool dirs + `model-runtime/permission-engine.ts` (RBAC→scope→tenant→credential→audit) | Discovered; `permission-engine.ts` is real code, not the model deciding |
| LLM providers | Ollama-local only: `model-runtime/config.ts` (`AI_M1_URL`/`AI_M3_URL`, qwen3:0.6b/1.7b) + RAG embeddings via `RAG.embedding.url` | `model-runtime/config.ts:33-43`; `src/lib/rag/ingest.ts:69-80` |
| Orchestration | **External** AUTOPILOT Rust/Axum on `127.0.0.1:8401`, own `autopilot_runtime` DB — **source not in this repo** | `src/server/services/autopilot/client.ts:1-24`; `rust/` contains only gate-* crates, no autopilot crate, no `8401` |
| Outbox bridge | `worker/jobs/autopilot_outbox_relay.js` — cross-DB at-least-once relay, idempotency-key dedup | Discovered; real |
| Approvals | `public.operator_actions` + two-human approval (`[id]/approve`, DB trigger `trg_operator_actions_no_self_approval`, step-up) | `src/app/api/sysadmin/actions/[id]/approve/route.ts:1-8` |
| Python stack | `universityos/services/` — autonomous_orchestrator, execution_engine, autopilot/{executor,lifecycle,planner,registry}, model_gateway, policy_engine | Discovered; **separate deployment** (`universityos/deployment/compose/universityos.compose.yml`), not in root compose except the removed DI sidecar |

### 2.2 Direct answers

- **Which agents are registered?** 48 logical manifests (`agent_manifests`), seeded by migration — declarative only. Plus `universityos/agents/*.manifest.json` (5 synthetic agents) not wired to any runtime.
- **Discovery/registration?** None dynamic. Manifests are INSERT-only seed rows; no API creates/updates them.
- **Start/stop/pause/resume/terminate?** **Missing entirely.** No lifecycle API, no worker that runs manifests.
- **Inspect current task / model / provider / tokens / cost / latency?** Only `agent_traces` latency + tool status. **No token/cost tracking exists** — `omniroute_usage_ledger` table exists but **nothing ever writes it** (grep INSERT = 0), so the Control Studio "Task Timeline" renders an always-empty ledger.
- **Inter-agent communication?** Only via AUTOPILOT events (external service). Nothing in-repo.
- **Real orchestration engine or interface-without-engine?** **Interface without engine** for everything in-repo. The only real engine is the external AUTOPILOT service (not in repo, not in root compose) — the ACC AUTOPILOT tab proxies to it and correctly reports `AUTOPILOT_UNREACHABLE` (503) when it's down. That honesty is good; the gap is that nothing else has an engine.
- **Persistence across restarts / crash recovery / resume / idempotency?** Only AUTOPILOT's external DB + outbox relay (at-least-once, idempotency-key dedup) — verified in code, **not executed** (service not running here). In-repo agent executions: none to recover.
- **Terminate a runaway agent without affecting others?** **Missing** — no per-agent control exists.

### 2.3 Agent lifecycle diagram (current state)

```
                        ┌────────────────────────── NOT IN REPO ──────────────────────────┐
                        │  AUTOPILOT Rust/Axum :8401  (autopilot_runtime DB)              │
                        │  created→queued→context_assembly→planning→policy_check→         │
                        │  executing→waiting_approval→…→completed/failed/cancelled        │
                        └───────────────▲─────────────────────────────────────────────────┘
                                        │ HTTP (client.ts) + outbox relay (worker, cross-DB)
┌───────────────────────────────────────┼──────────────────────────────────────────────────┐
│ THIS REPO (gate_monitor DB)           │                                                  │
│                                      │                                                  │
│  agent_manifests (48 rows, seed-only) │   agent_traces ◄── tracer.ts (chat/tool/ocr/     │
│        │                             │              ◄── worker closed-loop job           │
│        ▼ (READ-ONLY, /api/agent/      │                                                  │
│         manifests)                    │   operator_actions ◄── approval workflow          │
│  Control Studio "Agent Mesh"          │        (two-human, step-up, DB trigger)          │
│                                       │                                                  │
│  toolGateway + permission-engine ──► LLM (Ollama local) ──► RAG embeddings               │
│  (per-request tool calls, NOT a       │                                                  │
│   persistent agent lifecycle)         │   omniroute_usage_ledger  ◄── NEVER WRITTEN      │
│                                       │   agent_registry (universityos) ◄── 0 readers    │
│  universityos/ Python stack ──► separate compose deployment, NOT wired to these consoles │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

**Conclusion:** the consoles present an orchestration *interface*; the only complete orchestration functionality in the picture lives in an external service whose source is not in this repo. Everything in-repo is read-only observability over traces, manifests, approvals, and circuit state.

---

## 3. Observability & telemetry (Phase 1.3)

### 3.1 Metric provenance matrix

| Metric (where shown) | Backend source | Calculation | Freshness | Fallback when absent |
|---|---|---|---|---|
| Automations Running (ACC Overview) | `/api/sysadmin/automation-controls` → `automation_controls` | count(enabled=true)/total | on-mount + refreshSignal | `—` + retry (honest) |
| Connected Services (ACC Overview) | `/api/admin/platform/integrations/overview` | enabled && healthy / total | on-mount | `—` (honest) |
| **Active Nodes (ACC Overview)** | `/api/sysadmin/infrastructure` → `os.hostname()` | **`hostname ? 1 : 0`** — fake node count | on-mount | `—` (honest) but the 1/0 is fabricated |
| Success Rate (ACC Overview) | `/api/sysadmin/actions?status=all` | executed+auto_executed ÷ (executed+rejected+expired) | on-mount | `—` (honest) |
| Agent Activity chart (ACC Overview) | **none** | — | — | explicit empty state "no queryId registered" (honest) |
| Forecast confidence (ACC Approvals) | `infra_forecasts` table | stored; written by `worker/jobs/infra_forecaster.js` (real linear regression) | worker cadence | empty (honest) |
| LLM Circuit (`/sysadmin/ai` + `/api/agent/llm-circuit`) | `llm_circuit_state` table | stored; written on probe failure (`bridge-and-ai.ts`, harness routes) | 30 s poll | `—` (honest) |
| Outbox pending/sent/deadLetter (`/sysadmin/ai`) | `domain_outbox` counts | stored | 30 s poll | `—` (honest) |
| **Throughput chart kernel curve (`/sysadmin/ai`)** | client-side sliding window | **`sampleNow(last.agent, 0, 0)` when counters missing → fabricates kernel=0** | 30 s | contradicts its own "not invented" comment |
| **Campus Nodes "● ONLINE" (`/sysadmin/ai`)** | `orgUnits`/`facilities` from catalog | **hardcoded `status:"online"`** for every node | 30 s | always ONLINE regardless of reality |
| Token usage / cost (Control Studio Timeline) | `omniroute_usage_ledger` | rollup of ledger rows | — | **ledger never written → always empty** |
| Agent traces (ACC Traces) | `agent_traces` | last 7 days, LIMIT 100 | on-mount | empty state (honest) |
| Queue depth / DLQ (`/sysadmin/ai`) | `domain_outbox` DEAD_LETTER | stored | 30 s | `—` (honest) |
| Provider health | **no provider-health signal exists** | — | — | would be fabricated |

### 3.2 Direct answers

- **Real measurements:** outbox counts, llm_circuit_state, infra_forecasts, agent_traces, operator_actions, automation_controls, os.* telemetry, pg_stat_activity. All stored/computed server-side.
- **Derived:** ACC KPI ratios (computed client-side from real API payloads — legitimate).
- **Cached:** catalog via `/api/config/catalog` (cache_info exposed); nothing stale-masked.
- **Estimated:** none.
- **Unavailable-but-fabricated (the defect class):** Active Nodes 1/0, campus-node "ONLINE", throughput kernel=0 sample, omniroute ledger (empty by absence of writer, not by absence of data).
- **Refresh intervals:** `/sysadmin/ai` 30 s poll (`useControlPlaneData` POLL_MS); ACC tabs on-mount + manual refreshSignal; layout overview 30 s. **No metric exposes a last-successful-observation timestamp** except llm_circuit (last_failure_at/last_success_at) and traces created_at.
- **Stale telemetry identifiable?** Only for llm_circuit + traces. Outbox/infra/catalog have no as-of timestamp surfaced → a stale panel looks live.
- **Failed vs zero distinguished?** Mostly yes (error states + `—`). Exception: the three fabrications above collapse "unavailable" into a plausible value.
- **Correlate execution ↔ traces ↔ tool calls ↔ API requests?** Partially. `agent_traces.request_id` + `session_id` exist and RLS gates reads to sysadmin/admin; redactor strips secrets/UUIDs (`src/lib/agent/redactor.ts`). But there is **no trace-ID propagation into toolGateway calls or AUTOPILOT missions**, so cross-service correlation is not achievable today.
- **Historical performance?** `agent_traces` is 7-day-bounded (route LIMIT + window); no long-term history.
- **Audit trail for admin/config changes?** Yes for operator_actions decisions (`addAudit`), automation-controls (disabled_by/reason), kill-switch. **Not** for manifest edits (none exist) or catalog config.

---

## 4. ACC capability audit (Phase 1.4)

| Capability | UI | API | Backend works? | Authz server-side | Tested? | Observable result? |
|---|---|---|---|---|---|---|
| Agent registration/discovery | Control Studio Agent Mesh (read) | `/api/agent/manifests` GET | Read-only over seeded rows | `withAuthorization` sysadmin+admin | static seed test (50 passed, Executed) | rows render |
| Agent lifecycle controls | **none** | **none** | **missing** | — | — | — |
| Task/execution monitoring | ACC Traces tab | `/api/sysadmin/agent-traces` | real query, 7d | `withAuthorization` | none | rows or empty state |
| Approval workflows | ACC Approvals tab | `/api/sysadmin/actions` + `[id]` PATCH + `[id]/approve` POST | real; two-human + DB trigger + step-up | `withMutationGuard` step-up | none found | success/fail surfaced |
| Human-in-the-loop | Approvals + kill-switches | automation-controls PATCH | real (red button, SEV-3 status update) | `withMutationGuard` + `requiresStepUp` | none | yes |
| Tool execution visibility | ACC Traces (tool_name/status) | agent_traces | real | sysadmin+admin + redactor | none | yes |
| Trace inspection | ACC Traces + filter | agent_traces | real | yes | none | yes |
| Knowledge base | ACC KB tab | `/api/admin/kb/documents` POST | real ingestion (fail-closed on embedding outage, 503) | `withAuthorization` + `assertCsrf` | none | yes (explicit errors) |
| Model/provider config | **none** | **none** | missing (only env-var Ollama config) | — | — | — |
| Infrastructure monitoring | ACC Infra tab | `/api/sysadmin/infrastructure` | real `os.*` + pg_stat_activity | sysadmin+admin | none | yes |
| Telegram gateway | ACC Telegram tab | `/api/bot/telegram-sync|verify` | real | guarded | none | yes |
| AUTOPILOT integration | ACC tab 6 | `/api/sysadmin/autopilot` proxy → external :8401 | proxies; honest 503 when unreachable | `withApiChain` sysadmin | none | yes |
| Emergency stop/recovery | kill-switch + lockdown | `/api/admin/external-mcp/kill-switch` POST | real | `withAdminMutation` | none | yes |
| Agent permissions/limits | Control Studio (manifest fields) | manifests read-only | declarative only | — | seed test | rows |

**Pattern:** read/observability capabilities are real and honestly gated. **Lifecycle, model-config, and token/cost capabilities are missing entirely** — not broken, absent.

### 4.1 Defects found in this pass (beyond the earlier UI audit)

1. **`visualGateway` writes to `agent_traces` with columns that do not exist** — `src/server/services/autonomous/vision/visualGateway.ts:77` inserts `(agent_name, prompt, response, metadata)`; no migration creates those columns (`database/migrations/20270131000043_agent_traces.sql` has request_id/actor_role/lane/…; no ALTER adds them). **This INSERT fails at runtime** (and would store prompts/responses — a PHI/secret leak vector — if the columns ever existed). Severity: HIGH (broken write + latent data-exposure design).
2. **`omniroute_usage_ledger` is never written** — Control Studio Task Timeline + token/cost views are structurally always-empty. Severity: MEDIUM (misleading empty, not fabricated — but implies a cost-tracking capability that doesn't exist).
3. **`agent_registry` table (universityos_core) has 0 readers/writers** — dead schema. Severity: LOW.
4. **Two ControlStudio implementations** — `sysadmin/control-studio/ControlStudio.tsx` (24 KB, used by `/sysadmin/control-studio`) vs `cejos/studio/ControlStudio.tsx` (109 KB, used by `/sysadmin/cejos/studio/*`). Divergent duplicates of the same studio. Severity: MEDIUM (drift risk).
5. **Outbox replay reports success on no-op/failure** — `src/app/api/sysadmin/outbox/replay/route.ts:31` `.catch(() => {})` + unconditional `replayed: 1`; no rowCount check. Severity: MEDIUM (UI can claim success when nothing happened).
6. **No step-up on outbox replay** — it's a state-changing DB mutation gated only by role. Severity: LOW-MEDIUM (consistent with other sysadmin mutations, but replay re-queues events).
7. **SSE endpoints** (`/api/admin/alerts/stream`, occupancy, lockdown, chat) — auth via httpOnly cookie (same-origin EventSource), RLS + tier checks present. **Adequate**, but no per-stream authorization beyond role tier; note for hardening, not a defect.

### 4.2 Tests executed (offline, no DB)

| Suite | Result |
|---|---|
| `agent-manifests-seed.test.ts` + `control-studio.test.ts` + `role-tool-gating.test.ts` | **50 passed (Verified)** |
| `csrf-coverage-gate.test.ts` + `external-mcp-tool-harness.test.ts` + `executive-agent-tools.test.ts` | **81 passed (Verified)** |
| `role-tool-schema-wiring.test.ts` + `permission-forward-bundle.test.ts` + `pr-05a-interaction-coverage.test.ts` | **34 passed (Verified)** |
| CSRF coverage gate (`node scripts/check-csrf-coverage.mjs src/app/api`) | **OK (Verified, earlier this session)** |
| ACC / control-plane **component** tests | **0 exist (Verified gap)** |
| Full unit suite (this session, earlier) | 1715 passed / 5 skipped / 0 failed (Verified) |

DB-dependent agent tests (real `agent_traces` writes, autopilot relay) were **not executed** — no DATABASE_URL, services forbidden. Marked Unverified.

---

## 5. Security & permissions (Phase 1.5)

### 5.1 What holds up (Verified/Discovered)

- **Independent API authz**: every audited endpoint re-checks role server-side (`withAuthorization`, `withApiChain`, `withMutationGuard`, `withAdminMutation`). `AuthGuard` is never the only gate. An ordinary admin cannot reach sysadmin-only routes by direct request — role checks are in the route wrappers, and `agent_traces` has RLS (`agent_traces_sysadmin_read` policy, migration 20270131000043).
- **Admin vs sysadmin**: differentiated via `TIER`/role arrays per route; sysadmin-only on kill-switch-adjacent and replay routes.
- **Step-up auth**: present on the genuinely dangerous mutations — `automation-controls/[id]` PATCH (kill switch), `actions/[id]` PATCH + `[id]/approve` (two-human approval), lockdown, reset-password, session revoke-all, muster close. **Gap**: outbox replay has no step-up (LOW-MED).
- **CSRF**: gate passes (Verified); `withApiChain` auto-CSRF for `auth:"user"`; kb/documents has explicit `assertCsrf`; `/api/mcp` Bearer exemption documented.
- **Replay resistance (approvals)**: DB trigger `trg_operator_actions_no_self_approval` + status='pending' guard makes re-deciding an executed/expired row a no-op; two-human rule enforced in DB, not just app.
- **Secrets in traces/logs**: `src/lib/agent/redactor.ts` strips password_hash/secret/token/api_key/hmac_secret/dh/x-mw-signature and internal UUIDs for non-super-admins; applied in agent-traces route. `permission-engine.ts` keeps the credential out of prompts ("never placed in any model prompt and redacted from all logs").
- **Tool permissions per agent**: `permission-engine.ts` maps tool → requiredCapabilities → provider credential; RBAC→scope→tenant→credential→audit. Fail-closed.
- **Rate limits**: present on mutation routes (`withRateLimit`/rateLimit options); llm-circuit GET 60/min.
- **Concurrent admin actions**: approval decisions use `withTransaction` + status guard; outbox relay uses `FOR UPDATE SKIP LOCKED` + idempotency keys.

### 5.2 Findings with severity

| # | Finding | Severity | Evidence |
|---|---|---|---|
| S1 | `visualGateway` agent_traces INSERT uses nonexistent columns → runtime failure; design would store raw prompts/responses if columns existed (prompt/response leakage into a sysadmin-readable table) | **HIGH** | `visualGateway.ts:77` vs `20270131000043_agent_traces.sql` |
| S2 | Outbox replay: swallowed errors + unconditional success + no rowCount check + no step-up | MED | `outbox/replay/route.ts:26-33` |
| S3 | Two divergent ControlStudio implementations (drift → one can lag on a security fix) | MED | `cejos/studio/ControlStudio.tsx` vs `sysadmin/control-studio/ControlStudio.tsx` |
| S4 | No last-observation timestamps on outbox/infra/catalog panels → stale looks live | MED | `useControlPlaneData.ts`, `state/route.ts` |
| S5 | `omniroute_usage_ledger` writer missing → cost/token governance unverifiable | MED | grep INSERT = 0 |
| S6 | SSE streams authorized by role tier only; no per-resource check beyond RLS on chat groups | LOW | stream routes |
| S7 | Dead `agent_registry` table (attack surface with no owner) | LOW | 0 refs |
| S8 | Provider credentials: only Ollama-local (no cloud keys) + RAG embedding key via env — no encryption-at-rest story for future cloud providers | LOW (today) | `model-runtime/config.ts`, `rag/config.ts` |

### 5.3 Privilege-escalation paths

None found in the audited surface. The dangerous mutations are consistently double-gated (role + step-up/CSRF/rate-limit), and the approval flow's self-approval guard is in the DB. The main *integrity* risks are S1/S2 (false success / broken writes), not escalation.

---

## 6. API & backend completeness (Phase 1.6)

### 6.1 Endpoints returning success without doing the work

- **`POST /api/sysadmin/outbox/replay`** — returns `ok({replayed:1})` even when the UPDATE matched 0 rows or threw (`.catch(() => {})`). **Confirmed defect (S2).**
- Everything else audited checks rowCount or returns explicit NOT_FOUND/400 (actions PATCH re-queries status when rowCount=0; automation-controls returns NOT_FOUND on 0 rows).

### 6.2 Silently swallowed exceptions

- `tracer.ts` `recordAgentTrace(...).catch(() => {})` — traces are best-effort (acceptable for observability, but means trace loss is invisible).
- `toolGateway.ts` pending-items query `.catch(() => ({rows:[]}))` — degrades to empty, hides DB errors from the agent UX.
- `outbox/replay` (S2) — the harmful one.

### 6.3 Affected-row checks

- actions PATCH: yes (re-query on 0). automation-controls: yes (NOT_FOUND). outbox replay: **no**. kill-switch: via withAdminMutation + SQL WHERE.

### 6.4 Async completion tracking

- AUTOPILOT: mission state machine + outbox relay (at-least-once) — tracked durably (external service). In-repo: no long-running agent tasks exist to track.

### 6.5 Retries

- Outbox relay: safe (idempotency_key dedup). infra_forecaster: idempotent INSERT-per-window (verify before relying). operator_actions decisions: guarded by status='pending' (safe replay).

### 6.6 Contract consistency across consoles

- **Inconsistent.** `/sysadmin/ai` uses `ok({data})` envelope unwrapped in the hook; ACC tabs use `useApi().request` with `res.success/res.data`; Control Studio uses its own readers. Three response-handling conventions. Error shapes differ (`fail(code,message)` vs `{success,error}`). Unification target: one envelope + one error contract.

---

## 7. Frontend integration & navigation (Phase 1.7)

- **IA manifest**: neither `/sysadmin/agent-command-center` nor `/sysadmin/ai` nor `/sysadmin/control-studio` is in `packages/sysadmin-console-kit/manifest/ia.json` (Verified: 0 entries). ACC is reachable only via a "Telegram Gateway" link on the roles page; `/sysadmin/ai` only by typing the URL. **The consoles are effectively undiscoverable.**
- **Orphaned components**: `OrphanPanels.tsx` (imports AgentCommandCenter, rendered nowhere); `cejos/studio/ControlStudio.tsx` duplicate; legacy `AdminControlPlane.jsx` (verify).
- **Duplicate hooks/polling**: `useControlPlaneData` (30 s) + per-ACC-tab fetches + layout overview poll (30 s) + Control Studio readers — four polling mechanisms, no shared cache.
- **Refresh controls**: ACC "Refresh" bumps `refreshSignal` into 6/7 tabs (AutopilotMissionsClient takes no props → AUTOPILOT tab never refreshes). `/sysadmin/ai` refresh works (re-polls).
- **States**: loading/empty/error implemented well in ACC (explicit empty states, retryable errors). Permission-denied state: relies on AuthGuard redirect (no in-page denied state). Stale state: not represented (S4).
- **Small displays**: `/sysadmin/ai` has a mobile `<select>` section switcher + hidden desktop sidebar — usable. ACC tabs wrap. OK.
- **Destructive vs ordinary**: kill-switch/approval/replay are not visually differentiated from ordinary controls (no confirm dialogs on replay/kill-switch in the audited components).

---

## 8. Integration design (Phase 1.6 design) — target state

### 8.1 One authoritative source of agent state

Create a single **Agent Control Plane service** (in-repo, Next.js API + Postgres) that owns:
- `agents` registry (replace declarative-only `agent_manifests` with lifecycle-bearing rows: status, current_task, model_profile, last_seen_at)
- execution records (start/stop/pause/resume/terminate, crash detection, resume points)
- unified trace/event stream (one trace-ID propagated tool calls ↔ missions ↔ API requests)
- token/cost ledger (actually written by the LLM middleware)
- policy/approval hooks and audit

**Do not build a second orchestration engine.** Reuse the existing AUTOPILOT integration pattern (durable state machine + outbox relay) if an engine is needed; otherwise make the in-repo plane the authority and treat AUTOPILOT as an upstream executor.

### 8.2 Shared telemetry contracts

- One envelope `{ success, data, meta:{ as_of, source, stale } }` + one error contract `{ code, message }`.
- Every metric carries `as_of` + `source`; UI renders "unavailable" (never a fabricated value) when `source` is missing/stale.
- Single polling/cache layer (one hook or SWR/React Query) shared by both consoles.

### 8.3 Ownership split (answers Phase 3 Q4)

- **AI Console (`/sysadmin/ai`)** → Intelligence & Configuration: model providers, model profiles, agent definitions/manifests editing, prompts, knowledge base, policies, tool authorization config, resource allocation. Read-mostly config surface.
- **Agent Command Center** → Operations & Control: live agents, executions, traces, approvals queue, queues/DLQ, failures, costs, health, emergency controls, AUTOPILOT monitoring. Action surface.
- **Control Studio** → retire or fold into ACC (its Agent Mesh/Task Timeline become ACC tabs once the ledger is real); delete the 109 KB duplicate.
- **Shared backend** as above. This matches your recommended two-layer split and is achievable **only after** §8.1 exists.

### 8.4 What must stay separate

Approval/kill-switch (operational, step-up-gated) stays in ACC. Model/policy configuration stays in AI Console. Do not merge the two permission models — config changes are admin/sysadmin + audit; operational controls are sysadmin + step-up.

---

## 9. Testing & verification strategy (Phase 1.7)

Gaps (Verified): zero component tests for ACC/control-plane; no contract tests for the agent APIs; no lifecycle tests (nothing to test yet); telemetry-correctness tests absent.

Strategy (post-approval, TDD):
1. **Contract tests** for every console endpoint (schema, authz, CSRF, error shape) — vitest + route handlers, DB-gated where needed (`HAS_DB` convention).
2. **Telemetry provenance tests** — assert no fabricated fallbacks (unit-test the hooks/renderers with missing-data fixtures).
3. **Authorization matrix tests** — admin vs sysadmin vs ordinary-user direct-request denials.
4. **Approval workflow tests** — two-human, replay, status-guard (DB-gated).
5. **Lifecycle tests** — once §8.1 exists: start/stop/crash-resume/idempotency.
6. **Frontend integration** — jest+jsdom (existing `tests/gate` ui project) for tab refresh, empty/error/stale states.
7. **Regression** — keep the 1715-test unit suite green; CSRF gate in CI.

Nothing in §9 has been executed beyond the offline suites listed in §4.2.

---

## 10. Required deliverables — status

| # | Deliverable | Status |
|---|---|---|
| 1 | Current-state architecture diagram | Done (§2.3, ASCII) |
| 2 | Target-state architecture diagram | Proposed in §8 (diagram pending approval) |
| 3 | Component & API inventory | Done (§1.1, §2.1, §4) |
| 4 | Agent capability matrix | Done (§4) |
| 5 | Metric provenance matrix | Done (§3.1) |
| 6 | Security findings w/ severity | Done (§5.2) |
| 7 | Duplicate/orphaned/deprecated inventory | Done (§1.4, §4.1, §7) |
| 8 | Branch integration & merge-risk report | **N/A — no integration branch exists** (all local branches deleted earlier this session; repo is single-branch `main` @ `0b895d44d`, verified superseded `feat/integrate-university-platform` deleted). Nothing to merge. |
| 9 | Frontend IA proposal | Done (§8.3, §7) |
| 10 | Backend integration proposal | Done (§8.1–8.2) |
| 11 | Prioritized roadmap | Below |
| 12 | Acceptance criteria & verification plan | §9 + below |

### Prioritized roadmap (for approval — NOT started)

- **P0 (trustworthiness, no new features):** fix S1 (visualGateway broken/leaky insert), S2 (replay honesty + step-up), remove the 3 fabrications (Active Nodes, campus ONLINE, kernel=0), wire ACC refresh to AUTOPILOT tab, add `as_of`/stale to telemetry, delete OrphanPanels + dedupe ControlStudio.
- **P1 (discoverability + contracts):** add both consoles to `ia.json`; unify response envelope/error contract; one shared polling layer.
- **P2 (real agent plane):** §8.1 registry+lifecycle service; write the token/cost ledger; trace-ID propagation.
- **P3 (orchestration decision):** adopt/extend AUTOPILOT vs in-repo executor — requires the Phase 3 decisions below.

### Acceptance criteria (proposed)

- No UI element displays a value without an authoritative `source` + `as_of`; missing → explicit "unavailable".
- Every state-changing endpoint: role gate + CSRF + (for dangerous ops) step-up + rowCount-checked result.
- Both consoles reachable from the IA manifest; zero orphaned duplicates.
- Contract + provenance + authz test suites green in CI; component tests for every tab.

---

## 11. Open questions requiring YOUR decision (Phase 3)

1. **Scope** — complete AI operations platform / monitor-only / configure+operate / all-AI-infrastructure?
2. **Access** — sysadmin-only / sysadmin+admin split / per-role / configurable RBAC?
3. **Autonomy** — approve-everything / policy-bounded autonomous / full AUTOPILOT+intervention / per-agent levels?
4. **Organization** — two workspaces+shared backend / one unified console / landing+workspaces / your call after §8?
5. **Priority** — make-existing-functional / build-lifecycle / integrate-all / audit-then-build-everything?
6. **AUTOPILOT** — is the external Rust service (not in repo) in scope to adopt, or should the in-repo plane become the authority?
7. **universityos/ Python stack** — integrate, retire, or leave as separate deployment?

**No implementation has been performed. Awaiting your answers to §11 + roadmap approval before any code changes.**

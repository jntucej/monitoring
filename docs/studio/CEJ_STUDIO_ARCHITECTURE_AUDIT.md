# CEJ Studio — Phase 0 Architecture Audit

Repository: `/Users/akarsh/monitoring` · Scope: `/sysadmin/cejos/studio` + supporting API routes / lib modules.
Status: read-only source audit. No code changes, no migrations run, no server started.

---

## 1. Data-access duplication (P0-1)

Five parallel fetch/unwrap implementations coexist:

| Pattern | File(s) | Envelope handling | Auth | Retry | Abort | Timeout |
|---|---|---|---|---|---|---|
| `liveAdapter.listAgents/listMissions/listWorkers/listTools` | `src/lib/cejos/api/live-adapter.ts` (221-line adapter + index.ts mode resolver) | `res.ok && parsed.success` via internal `fetchJson` | Bearer token (adapter-level) | No | No | No |
| `fetchJson` (local) | `src/components/cejos/studio/ArchitectureExplorer.tsx` ~line 220, used by MemoryGraph too? (no — MemoryGraph raw fetch) | `res.ok && body.success` check, unwraps `body.data` | None (relying on cookie session) | No | No | No |
| `requestPayload` | `src/components/sysadmin/control-studio/ControlStudio.tsx` lines 74–97 | `res.success` then unwraps `{success,data}` envelope; throws `message ?? error` | `useApi().request` (JWT + session token) | 3× on 5xx | No | No |
| `requestData` | `src/components/cejos/studio/BrainstormCanvas.tsx` lines 408–433 | Identical logic to `requestPayload` — duplicate | `useApi().request` | 3× on 5xx | No | No |
| `useApi().request` | `src/hooks/useApi.ts` | `success: true, data: <raw response JSON body>` (no envelope unwrap) | JWT + session token | 3× on 5xx w/ backoff | No | No |
| Raw `fetch` in MemoryGraph | `src/components/cejos/studio/MemoryGraph.tsx` line 495 | `body.data` read directly, no `success` check | Cookie session | No | No | No |

**Finding:** `requestPayload` and `requestData` are functionally identical (added independently for the same fix). Neither uses AbortController. No timeout handling anywhere. No deduplication. No cache invalidation. `useApi` retries 5xx 3× regardless of whether the request is a mutation — a retried PUT brainstorm save after a transient 503 would write the board twice (the audit event would record it, so impact is bounded, but it violates "mutations are never automatically retried when they could produce duplicate effects").

**Also found:** `src/lib/cejos/control-studio-contracts.ts` header says *"All data in the UI is SIMULATED"* — leftover from the pre-live era. The contracts are still used for types (harmless) but the comment is misleading. Should be updated or removed.

**Severity:** Medium (maintainability + mutation-retry risk). No broken behavior, no data loss today — but the retry path is a latent correctness issue for PUTs.

---

## 2. Event system (P0-2)

**Current state:** No studio-scoped event bus. No `StudioEvent` type. No cross-workspace invalidation.

**Existing infra that can be reused:**
- `src/lib/identity/events.ts` — typed domain-event bus for identity module (not studio).
- `src/lib/websocket.ts` — `cejosWS` class for gate traffic/status/alerts. Not applicable to studio; studio has no live gate data.
- `domain_outbox` table — already emits `TOPLOGY_MUTATED`, `KB_CONFIRMED` events. The outbox *is* the event source; no new broker needed.
- SSE endpoints exist for chat/occupancy/alerts/lockdown/analytics/biometric/gate/bot/notifications (`/api/*/stream` or `/api/*/live`). None cover studio-specific events yet, but the pattern is established.

**Finding:** The typed event contract (`StudioEvent`) does not exist. The natural approach is: (a) add a lightweight in-memory pub/sub scoped to the studio layout (a `useSyncExternalStore`-backed context or a simple module-level emitter), (b) have BrainstormCanvas publish `brainstorm.board.saved` after a successful PUT, (c) have ArchitectureExplorer publish `agent.manifest.stale` on load, (d) wire a small SSE or polling endpoint `/api/sysadmin/studio/events` that emits outbox-driven events for policy/verification/manifest updates. No new service.

**Severity:** Low (feature gap, not defect). The five workspaces are currently independent by design; cross-workspace refresh is an enhancement.

---

## 3. Brainstorm concurrency (P0-3)

**Current state:** `brainstorm_boards` table has no `version` column. The PUT route upserts with `ON CONFLICT (board_key) DO UPDATE` — a stale save silently overwrites the newer board. The client uses a 1.2s debounced auto-save and a `lastSavedRef` string comparison to skip no-op saves, but there is no version token on the wire.

**Migration check:** `database/migrations/20290112000000_brainstorm_boards.sql` — no `version` column. No optimistic concurrency.

**Risk matrix:**
- Two admins open the board simultaneously, both edit, both save: last writer wins, the first writer's changes are lost silently. No 409. No conflict UI.
- Autosave after network blip: client's `lastSavedRef` matches the stale local state, so it skips the save — the server state is silently stale.
- Tab close mid-debounce: the in-flight PUT may arrive after the tab's intended final state; no recovery.

**Fix shape:** Add `version INTEGER NOT NULL DEFAULT 0` to the table. PUT body includes `expectedVersion`; SQL: `UPDATE ... SET version = version + 1, ... WHERE board_key = $1 AND version = $expectedVersion`. Zero rows affected → HTTP 409 + `body.error = "BOARD_CONFLICT"`. Client shows a conflict banner with "Reload newer board" / "Overwrite with my changes" buttons. On GET, return the current `version`. This is a one-column migration + route change + one component state addition.

**Severity:** High (data-integrity risk in a shared collaborative surface). The failure mode is silent loss of another admin's work.

---

## 4. Knowledge Graph edge model (P1-4)

**Current state:** `MemoryGraph.tsx` derives edges client-side from `shared topic/category between knowledge and documents, and keyword overlap between a gap query and a knowledge/document entry`. No typed relationships in the API response. `confirmed_knowledge` table has a `topic` column; no edge table. No provenance, no confidence scores, no `DEPENDS_ON`/`USES` semantics.

**What exists in DB (from memory-graph route):**
- `confirmed_knowledge` — confirmed Q&A rows, keyed by `question_pattern`, `topic`, `answer_text`, `source_kind`.
- `campus_knowledge_docs` — published docs, with `topic`, `keywords`.
- `agent_abstentions` — gaps, with `topic`, `question_text`.
- `agent_traces` — activity feed (7d, capped).

**Finding:** Introducing typed relationships (DEPENDS_ON, USES, OWNED_BY, etc.) requires a new `knowledge_edges` table with `relationship TEXT`, `provenance TEXT`, `confidence REAL NULL`, `source_type TEXT` (one of `verified`/`source-derived`/`keyword`/`inferred`), `created_by UUID`, `created_at`. The API endpoint would return edges alongside nodes. The client would color/dash/solid-code by relationship type and `source_type`, and never present `inferred` as verified. This is a Phase 2 feature, not a defect.

**Severity:** Low (feature gap). The current keyword-derivation is honest (labeled "shared topics/keywords") and not misleading in the UI copy.

---

## 5. Assistant / context engine (P1-5)

**Current state:** The brainstorm assistant (`/api/sysadmin/brainstorm/assistant`) serializes the current board into the system prompt. When `RAG_LLM_API_KEY` is absent, it falls back to a deterministic board search and returns `mode: "deterministic"` — this is honest and correct. No Studio-wide context engine. No cross-workspace context (agent manifest, traces, verification runs) is injected into the assistant prompt.

**What exists for retrieval (from architecture audit):**
- `src/lib/rag/llm.ts` — `streamCompletion` using `RAG.llm` config.
- `src/lib/rag/retriever.ts` — vector/keyword retrieval over knowledge base.
- `src/lib/intelligence/events/schema.ts` — normalized event contract (types, actor_ref, metadata allowlist) already exists for security/operational events.
- `/api/sysadmin/self-improvement` returns gaps + confirmed knowledge + abstention counts.
- `/api/agent/manifests` returns the full manifest registry with `capabilities`, `allowedTools`, `status`, `autonomyLevel`.

**Finding:** A unified context engine is feasible without new services: compose retrieval from the existing routes into a context envelope before calling `streamCompletion`. The permission-aware retrieval layer is already gated by the `requiredRole` chains. The critical safety requirement — "retrieved content must never override system instructions" — is met by the existing prompt structure (system message first, board JSON second). The gap is breadth, not depth: today the assistant only sees the brainstorm board, not agent manifests, traces, or verification runs.

**Severity:** Low (feature gap). No safety defect.

---

## 6. Reliability / system health (P2-6)

**Current state:** `/api/sysadmin/state` already exposes: `outbox` (pending/sent/deadLetter/total), `outboxDlq` (array), `dedupHits`, `adapters` (from `integration_adapters` table, with `status` and `transport_kind`), `observability.infrastructure` (hostname, uptime, cpu, memory, loadAvg), `observability.database` (available, sizeBytes, connections, lockCount), `observability.redis`, `observability.prometheus`, `backup.deployments`, `lastBackupAt`. This is already a unified system-health source.

**Finding:** The ArchitectureExplorer deployment view already renders most of this. A dedicated "Reliability" workspace would be a new page reusing the same `/api/sysadmin/state` payload — no new data needed. The three-concept distinction (health / freshness / confidence) is not yet encoded: `state` reports current values but no `staleSince` or `confidence` field. Adding a `lastQueriedAt` timestamp to the response and a `dataCompleteness` flag would close the freshness gap.

**Severity:** Low (feature gap, not defect). The data source already exists and is honest.

---

## 7. Command palette / deep links (P2-7)

**Current state:** No `Cmd/Ctrl+K` palette. No deep-link query params for view state. `StudioNav` is a static tab bar. `?view=agents` / `?node=xxx` URL params are not read by any page.

**Finding:** Feature gap. `useSearchParams` + a small palette overlay in `layout.tsx` would address this. No existing implementation.

**Severity:** Low.

---

## 8. Testing gaps (P0-10)

**Current state:** 38 targeted tests (4 files). Coverage:
- `control-studio.test.ts` — route strings + 6 view keys.
- `sysadmin-self-improvement-route.test.ts` — mock query/withTransaction/withApiChain; role gate; promote/dismiss flow.
- `sysadmin-brainstorm-route.test.ts` — mock query/withApiChain/RAG/streamCompletion; GET empty/board; PUT upsert + audit; assistant LLM vs deterministic vs 502; role gate; CSRF declared.
- `sysadmin-memory-graph-route.test.ts` — mock query; GET empty/board; role gate.

**What is NOT tested:**
- Concurrency: two PUTs with version mismatch → 409. No version column, so not testable yet.
- Non-sysadmin access: route-level role gate is tested by option inspection (`opts.requiredRole`) not by simulating a non-sysadmin JWT. No integration-level auth test.
- IDOR: `brainstorm_boards` has a single shared row keyed by `cejos-studio-default`; no user-scoped access path. No IDOR surface exists today.
- LLM timeout: tested (502 case covered in brainstorm-route.test.ts).
- Malicious document / prompt injection: not tested; not applicable until context engine ingests arbitrary content.
- Stale graph response: MemoryGraph GET has no version; not applicable until concurrent updates are introduced.

**Severity:** Medium (for the concurrency fix, which will need tests; the other gaps are lower risk given the current single-row, single-key design).

---

## 9. Security review of mutation routes

All mutation routes checked:
- `/api/sysadmin/brainstorm` PUT: `withApiChain` → `requiredRole: ["sysadmin","admin"]`, `bodySchema: PutBoardSchema` (zod), CSRF (non-safe method), rate limit 120/minute. ✓
- `/api/sysadmin/brainstorm/assistant` POST: same gate, `bodySchema: AssistantBodySchema`, rate limit 20/minute. ✓
- `/api/sysadmin/self-improvement` POST: same gate, zod discriminated union, rate limit 30/minute. ✓

**Finding:** No security defects in the studio mutation surface. CSRF is origin/Site-header based (validated in `src/lib/csrf.ts`); no token CSRF cookie required for studio routes (the `__Host-gate_csrf` cookie is used by ArchitectureExplorer's `csrfHeaders()` helper — this is a second CSRF layer on top of the origin check; both are correct and complementary).

---

## 10. Misleading artifacts to clean up

| Artifact | Location | Issue |
|---|---|---|
| `control-studio-contracts.ts` header comment | `src/lib/cejos/control-studio-contracts.ts` | Says "All data is SIMULATED" — stale, no longer true |
| `StudioOverview` brainstorm meta | `src/components/cejos/studio/StudioOverview.tsx` line 30 | Fixed: now "Server-saved board · live assistant" ✓ |
| `KnowledgeGraphStudio.jsx` | `src/components/cejos/studio/KnowledgeGraphStudio.jsx` | Deprecated, zero imports, retained per build directive. Header says "removal candidate once zero references confirmed" — zero references confirmed. Safe to delete. |

---

## Summary table

| # | Item | Severity | Action |
|---|---|---|---|
| 1 | 5 duplicate unwrap implementations + mutation retry risk | Medium | Phase 1: consolidate to one `studioClient` |
| 2 | No studio event bus | Low | Phase 2: add typed event emitter |
| 3 | Brainstorm no optimistic concurrency | **High** | Phase 1: add `version` column + 409 path |
| 4 | Keyword-only graph edges | Low | Phase 2: typed `knowledge_edges` table |
| 5 | Assistant sees board only | Low | Phase 2: context engine (read-only) |
| 6 | Reliability data exists, no freshness field | Low | Phase 3: `lastQueriedAt` + dedicated view |
| 7 | No command palette / deep links | Low | Phase 3: palette + URL params |
| 8 | Concurrency + auth tests missing | Medium | Phase 1: tests for version-mismatch 409 |
| 9 | Security surface | None | No defects found |
| 10 | Stale artifacts | Low | Clean up in Phase 1 |

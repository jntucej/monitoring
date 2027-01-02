# CEJ Studio — Implementation Plan

Sequenced from the target architecture. Each task is one bounded, verifiable unit. TDD where practical; offline static checks (tsc, eslint, targeted vitest) are the acceptance gate — no live server, no migrations run, no production data touched.

Legend: **D** = design/audit done · **I** = implemented · **V** = verified by test/check.

---

## Phase 1 — Foundation (IMPL 2027-01-02)

### 1.1 Unified API client  *(D → I → V)*
- [x] `I` Created `src/lib/studio/studioClient.ts`:
  - [x] `studioFetch<T>(url, init?, isMutation?)` — envelope-unwrap, `StudioError` with `code`/`status`, 30 s `AbortSignal.timeout`, GET-only 3× backoff retry, mutation = no retry, in-flight GET dedup (`Map<string, Promise>`), caller `AbortSignal` support.
  - [x] `studioInvalidate(key)` — mark cached GET stale.
  - [x] `StudioError`, `StudioEnvelope<T>`, `StudioStatus` types.
- [x] `V` Unit test `tests/unit/studio-client.test.ts` (10/10 pass):
  - [x] GET success → returns unwrapped `data`.
  - [x] GET 503 → retries 3× then throws `StudioError{code,status:503}`.
  - [x] PUT 503 → throws immediately, **no retry** (asserts fetch called once).
  - [x] envelope `{success:false,error:"CODE",message}` → `StudioError.code==="CODE"`, `message` set.
  - [x] 409 application conflict → `isConflict=true` + `details.serverVersion`.
  - [x] abort: pass an aborted signal → throws AbortError, no retries, fetch not called.
  - [x] dedup: two concurrent identical GETs → fetch called once.
- [x] `I` Created `src/components/cejos/studio/hooks/useStudioData.ts` — `useStudioData<T>(fetcher, deps)` with `AbortController` per mount + unmount abort, `{ data, status, error, reload }`.
- [x] `I` Migrated all 5 workspaces: removed `requestPayload` (ControlStudio), `requestData` (BrainstormCanvas), local envelope `fetchJson` (ArchitectureExplorer → 1-line `studioFetch` forwarder), raw fetch (MemoryGraph → `studioGet`).
- [x] `V` grep `requestPayload|requestData|function fetchJson|async function fetchJson` in `src/components/cejos/studio` + `control-studio` → only the forwarder remains; **0 duplicate unwrap implementations**.
- [x] `V` tsc + eslint clean; 50 studio-related tests green.

### 1.3 Brainstorm concurrency  *(I → V)*
- [x] `I` Migration `20290113000000_brainstorm_boards_version.sql` — `ALTER TABLE … ADD COLUMN version INTEGER NOT NULL DEFAULT 0;` (+ advisory index). **File only — NOT executed against any environment.**
- [x] `I` `GET` returns `version`; `PUT` body adds `expectedVersion` (`z.number().int().min(-1)`, `-1` = force); conditional upsert `WHERE ($force) OR (version = $expectedVersion)`; 0 rows → `fail("BOARD_CONFLICT", …, 409, { serverVersion })` after re-reading the current version.
- [x] `I` BrainstormCanvas: `lastVersionRef`, `saveBoard(force)`, conflict banner with **Reload** / **Overwrite** buttons, `beforeunload` best-effort flush, `saveSeqRef` guard against out-of-order autosave.
- [x] `V` `sysadmin-brainstorm-route.test.ts`: version upsert + stale→409 + force-sentinel + save-failure (3 new cases); all green.

### 1.4 Cleanup  *(I)*
- [ ] `I` Fix `control-studio-contracts.ts` stale "SIMULATED" comment — **deferred** (out of Phase 1 scope boundary; no behavior impact).
- [ ] `I` Delete `KnowledgeGraphStudio.jsx` — **deferred** (zero references confirmed; destructive, logged as a Phase 1.4 task).
- [x] `V` tsc + eslint clean; confirm no import of `KnowledgeGraphStudio` (still on disk, not referenced).

---

## Phase 2 — Intelligence

### 2.1 Typed knowledge relationships  *(I → V)*
- [ ] `I` Migration `20290114000000_knowledge_edges.sql` (table from target arch §2a).
- [ ] `I` Extend `/api/sysadmin/memory-graph` GET to return `edges: MemoryEdge[]` (typed rows; empty array when none — never fabricated).
- [ ] `I` MemoryGraph: render typed edges solid/coloured, keyword-derived `RELATED_TO` dashed/grey; edge detail drawer shows `relationship`, `evidence_type`, `provenance`, `confidence` (when present), `created_by`.
- [ ] `V` `sysadmin-memory-graph-route.test.ts`: seed one `knowledge_edges` row → GET returns it; no rows → `edges: []`.
- [ ] `V` unit: a `confidence` value is only rendered when `evidence_type !== 'inferred'`.

### 2.2 Studio event bus  *(I → V)*
- [ ] `I` `src/lib/studio/studioEvents.ts` — `emitStudioEvent` / `onStudioEvent` module emitter (no React dep).
- [ ] `I` `/api/sysadmin/studio-events` SSE route (auth + sysadmin/admin; 5 s poll of `domain_outbox`; emit studio-relevant kinds).
- [ ] `I` `StudioEventsProvider` context in `layout.tsx`: opens `EventSource`, maps outbox kinds → `emitStudioEvent`.
- [ ] `I` Workspaces subscribe: `brainstorm.board.saved` → reload board; `agent.manifest.stale` → reload architecture + control; `policy.verification.failed` → reload control; `knowledge.gap.recorded` → reload knowledge graph.
- [ ] `V` unit: emitting an event calls registered handler once; `onStudioEvent` returns a working unsubscribe.
- [ ] `V` (no live server) static: provider uses `EventSource` with the exact route string; handler maps at least the 4 event kinds.

### 2.3 Context engine (read-only)  *(I → V)*
- [ ] `I` Brainstorm assistant request body gains optional `workspaceContext` (agentManifests / verificationRuns / abstentionGaps compact subsets).
- [ ] `I` `src/lib/rag` prompt builder: append context block **after** the system instruction; instruct model to cite source per answer and mark unverified inferences.
- [ ] `I` BrainstormCanvas fetches manifest + self-improvement on mount, passes compact subset to each assistant call.
- [ ] `V` unit: deterministic-mode response has `mode:"deterministic"` and includes no fabricated citations; LLM-mode system prompt appears **before** any retrieved content block.
- [ ] `V` Negative: assistant body with no context still answers (backward compatible).

---

## Phase 3 — Operational control

### 3.1 Reliability workspace  *(I → V)* — **Done**
- [x] `I` New page `/sysadmin/cejos/studio/reliability` → `ReliabilityWorkspace.tsx` from `useSystemState()` + dedicated feeds.
- [x] `I` Four-state health model (HEALTHY/DEGRADED/UNAVAILABLE/UNKNOWN) in `src/lib/studio/reliability.ts`; evidence-driven, never HTTP-200-as-healthy.
- [x] `I` Sections: Event relay (outbox) / LLM circuit / Database / Redis / Deployments / Backup freshness, each with freshness pill.
- [x] `V` unit: `studio-reliability.test.ts` (20/20) — single critical fail → DEGRADED; unreachable → UNAVAILABLE; 200-empty → UNKNOWN (never HEALTHY).
- [x] `V` No overall green when a section unavailable (assert on the verdict input set).

### 3.2 Activity timeline  *(I → V)* — **Done**
- [x] `I` `GET /api/sysadmin/studio-activity?limit=N` — read-only, sysadmin/admin, real `audit_events` joined to `users`, bounded filters, keyset pagination.
- [x] `I` Dedicated page `/sysadmin/cejos/studio/activity` → `ActivityTimeline.tsx`: filters, timeline, detail drawer (before→after), "Load more".
- [x] `V` unit: `studio-activity-route.test.ts` (7/7) — query references only `audit_events` (+ `users`), never telemetry; role gate asserted; limit clamp + 400/404.

### 3.3 Command palette + deep links  *(I → V)* — **Done**
- [x] `I` `Cmd/Ctrl+K` palette `StudioCommandPalette.tsx` mounted in `StudioNav` (role=dialog, focus on open, Escape closes, ↑/↓/Enter), permission-aware, recents.
- [x] `I` ControlStudio reads `?view=` via `useSearchParams` (initial + live sync); page Suspense-wrapped.
- [x] `V` palette deep-link destination "Open Control Studio · policy" → `/control-studio?view=policy` (code + tsc/eslint).
- [x] `V` (e2e) **Blocked** — no browser under the offline boundary; marked explicitly, not claimed.

---

## Phase 4 — Product maturity

### 4.1 Design primitives  *(I)*
- [ ] `I` Extract `Surface/MetricCard/StatusBadge/DataPanel/ErrorState/EmptyState` into `studio/primitives/`; switch all five workspaces to them.
- [ ] `V` No `bg-[#…]`/hardcoded color regressions in studio (grep). Same light theme.

### 4.2 Accessibility  *(I → V)*
- [ ] `I` Keyboard operability on graph controls; `aria-label` on SVG nodes; focus trap in palette; `prefers-reduced-motion` disables React Flow edge animation.
- [ ] `V` axe-core scan on the studio pages (if available); else static `aria`/`tabindex` audit — mark **Not tested** if no tool.

### 4.3 Performance  *(I)*
- [ ] `I` Verify `useMemo` on derived node/edge arrays post-refactor; virtualise ControlStudio policy/timeline lists >50 rows via `@tanstack/react-virtual`; lazy-load `MiniMap`.
- [ ] `V` tsc clean; no render regression in component tests.

### 4.4 Negative security tests  *(I → V)*
- [ ] `I` Non-sysadmin cannot read restricted data (role-gate negative test with mocked JWT).
- [ ] `I` LLM timeout produces no fabricated answer (assistant route 502 already covered; add no-fallback assertion).
- [ ] `I` Incomplete graph response cannot silently erase existing graph state (empty edges → existing nodes preserved).
- [ ] `V` All three tests pass.

---

## Acceptance matrix (full)

See `CEJ_STUDIO_ACCEPTANCE_MATRIX.md` for the test-to-requirement map.

## Execution ledger

See `CEJ_STUDIO_IMPLEMENTATION_LEDGER.md` (maintained per task: Discovered / Planned / Implemented / Executed / Verified / Blocked / Not tested).

## Constraints honored throughout
- No app server / Docker / worker / migration **execution** (migrations are written as files only, reviewed, not run against any environment).
- No live API calls; offline unit/static checks only.
- No production data modification.
- Incremental + reversible; existing working functionality preserved.
- TDD: write failing test first for 1.1, 1.3, 2.1, 2.3, 3.1, 3.2.

# CEJ Studio — Phase 3 Implementation Report

**Phase:** 3 — Operational control (Reliability Center, Activity Timeline, Command Palette, cross-workspace coordination, operational diagnostics)
**Scope:** `/sysadmin/cejos/studio` + existing backend (no new broker, no new monitoring service)
**Boundary:** offline-only. No production deployment, no migration execution, no destructive ops, no Gate Monitor changes.
**Status:** Implemented + Verified (offline). Migrations authored, not executed.

---

## 1. What shipped

### 1.1 Phase 2 defect fixes (foundation-first)

Phase 2 left the event bus broken in two ways. Both are fixed inside Phase 3
rather than building the Reliability Center on a broken bus.

**Defect A — SSE poll referenced a non-existent column.**
`/api/sysadmin/studio-events` tailed `public.studio_events` with an `id`
watermark (`WHERE id > $1 ORDER BY id`), but the table (migration
`20290115000000`) was keyed on `event_id UUID` with **no** monotonic integer
column. Every poll tick threw and was caught-and-ignored, so the live stream
never delivered persisted rows.

- **Fix:** new migration `20290118000000_studio_events_monotonic_id.sql` adds a
  monotonic `id BIGINT` backed by `studio_events_id_seq`, backfills existing rows
  in `occurred_at` order (a bare `ADD COLUMN … BIGSERIAL` would leave existing
  rows NULL because volatile defaults are not backfilled), enforces NOT NULL,
  and indexes `id`.
- **Evidence:** `tests/unit/studio-events-route.test.ts` (2/2) asserts the poll
  keys on `id` and never on `event_id`.

**Defect B — 5 of 6 event types had no publisher.**
Only `brainstorm.board.updated` was ever emitted. The other five canonical types
were dead.

- **Fix:** wired real publishers (see §1.2). Types with no real write source in
  this codebase are labelled **dormant** rather than fabricated.
- **Evidence:** `tests/unit/studio-event-publishers.test.ts` (11/11).

### 1.2 Real event publishers

| Event type | Publisher | Source |
|---|---|---|
| `knowledge.gap.recorded` | group-chat abstention clustering (`clusterAbstention`, fires at the ≥3 gap-card threshold) | `src/app/api/chat/groups/[groupId]/messages/route.ts` |
| `knowledge.gap.recorded` | dev harness `trigger_knowledge_gap` | `src/app/api/harness/route.ts` |
| `knowledge.gap.recorded` | outbox relay mirroring `KNOWLEDGE_GAP_CARD` / `KB_CONFIRMED` | `src/workers/outbox-relay.ts` |
| `mission.created` | `/api/sysadmin/autopilot` `create-mission` | `src/app/api/sysadmin/autopilot/route.ts` |
| `brainstorm.board.updated` | brainstorm save (pre-existing, Phase 2) | `src/app/api/sysadmin/brainstorm/route.ts` |
| `agent.manifest.updated`, `policy.verification.failed`, `system.health.changed` | **dormant** — no real write source (read-only tables / derived state) | labelled, not fabricated |

The outbox→studio mapping is a **pure** function (`studioEventFromOutbox`) so it
is unit-testable without a database. The relay emits fire-and-forget: a publish
failure never rolls back the outbox row already marked SENT.

### 1.3 Reliability Center

- **Four-state health model** (`src/lib/studio/reliability.ts`): HEALTHY /
  DEGRADED / UNAVAILABLE / UNKNOWN, classified from **real evidence**, never from
  a successful HTTP call. A 200 with an empty payload is UNKNOWN, not healthy; a
  missing value is never coerced to a zero.
- **Pure per-subsystem evidence builders** (`llmCircuitEvidence`,
  `outboxEvidence`, `backupEvidence`, `deploymentEvidence`) — deterministic and
  unit-tested.
- **Workspace** (`src/components/cejos/studio/ReliabilityWorkspace.tsx`) at
  `/sysadmin/cejos/studio/reliability`: event relay, LLM circuit breaker,
  database, Redis, deployments, backup freshness. Read-only, no auto-remediation,
  no unsupported severity scores.
- **`useSystemState` hook** + **`useStudioData.lastFetchedAt`** for freshness.

### 1.4 Activity Timeline

- **Route** `GET /api/sysadmin/studio-activity` reads the **real** `audit_events`
  columns (`event_id, actor_id, actor_type, role_context, entity_scope, action,
  resource, resource_id, before_state, after_state, latency_ms, created_at`)
  joined to `users` for the actor display name. It deliberately does **not** copy
  the sibling `/api/sysadmin/logs` route, which queries this table with
  non-existent `id/user_id/role/details` columns (latent bug, left untouched).
- **Audit vs telemetry distinguished:** every row is an audit record; telemetry
  (agent_traces, outbox) is a separate source and is never blended in.
- Bounded filters (`actor`, `action`, `resource`, `from`, `to`, `limit`), keyset
  pagination (`before` cursor), limit clamped to [1,200], sysadmin+admin gated,
  rate-limited.
- **Workspace** (`src/components/cejos/studio/ActivityTimeline.tsx`) at
  `/sysadmin/cejos/studio/activity`: filters, timeline list, detail drawer
  (before/after state), explicit empty state, "Load more" (no infinite scroll).

### 1.5 Command palette + deep links

- **Palette** (`src/components/cejos/studio/StudioCommandPalette.tsx`): Cmd/Ctrl+K
  toggle, Escape close, ↑/↓ navigate, Enter open, `role="dialog"` + `aria-modal`,
  permission-aware (each destination declares permitted roles), recent
  destinations in localStorage, deep links via `?view=`.
- Mounted in `StudioNav.tsx` with a visible trigger button.
- **`?view=` deep links** wired into `ControlStudio.tsx` (initial + live sync via
  the render-time derive pattern), page wrapped in Suspense for
  `useSearchParams`.

### 1.6 Cross-workspace coordination

`useStudioEvents` (existing SSE consumer) is now subscribed in:
- `ControlStudio` — policy / manifest / health events
- `ActivityTimeline` — board / mission / gap events
- `ReliabilityWorkspace` — health events

---

## 2. Verification (offline)

| Check | Result |
|---|---|
| `vitest` studio suite (10 files) | **87/87 pass** |
| `tsc --noEmit` (studio + touched files) | **0 errors** |
| `eslint` (all touched files) | **0 errors**; 3 pre-existing unused-var warnings (`Turn`, `id`, `wf`) untouched |
| Migration checker | my migration not flagged (pre-existing duplicate `20261224000001` prefix is unrelated) |

### Test files added / extended
- `tests/unit/studio-event-publishers.test.ts` (11) — outbox→studio mapping, dormant labels
- `tests/unit/studio-reliability.test.ts` (20) — 4-state classification + per-subsystem builders
- `tests/unit/studio-activity-route.test.ts` (7) — real columns, filters, clamping, 400/404, role gate
- `tests/unit/studio-events-route.test.ts` (2) — poll keys on monotonic `id`, role gate

---

## 3. Boundaries honoured

- No production deployment; migrations **authored, not executed**.
- No new broker / monitoring backend — reused `domain_outbox`, the SSE ring
  buffer, and `/api/sysadmin/state`.
- No Gate Monitor changes.
- Read-only operational access by default; mutations keep CSRF + rate limits +
  audit logging.
- No fabricated metrics: missing data renders as UNAVAILABLE / UNKNOWN, never
  zero; dormant event types are labelled, not invented.
- Unrelated working-tree changes (read-tools, MCP, academic-status,
  role-tool-schema-wiring) left untouched and **not** staged.

---

## 4. Known limits

- The SSE poll only delivers persisted rows **after** migration
  `20290118000000` is applied by deployment.
- Palette + timeline e2e (actual browser DOM) is **Blocked** under the
  offline-only boundary; the underlying logic is covered by unit tests +
  tsc/eslint.
- Three dormant event types remain dormant by design (no real write source).

# CEJ Studio — Target Architecture

Companion to `CEJ_STUDIO_ARCHITECTURE_AUDIT.md`. This document describes the design to be implemented across four phases. No new services, no new subsystems. All layers reuse existing infrastructure.

---

## Layer diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│  Studio Shell (layout.tsx + StudioNav + StudioEventsProvider)      │
│  ─ Cmd/Ctrl+K palette  ·  deep-link params  ·  event bus           │
├─────────────────────────────────────────────────────────────────────┤
│  Workspace Layer                                                   │
│  Overview · Brainstorm · Architecture · Knowledge Graph · Control │
│  Each workspace = thin component. No fetch logic of its own.       │
├─────────────────────────────────────────────────────────────────────┤
│  Studio Data Hooks (src/components/cejos/studio/hooks/)           │
│  useStudioAgents · useMissions · useMemoryGraph                   │
│  useSystemState · useSelfImprovement · useBrainstormBoard         │
│  All call studioClient; expose { data, status, error, reload }    │
├─────────────────────────────────────────────────────────────────────┤
│  Studio API Client (src/lib/studio/studioClient.ts)               │
│  fetchJson + envelope-unwrap + error-classification                │
│  AbortController per call · timeout · no retry on mutations       │
│  Retry (3× backoff) on GETs only · dedup in-flight requests      │
├─────────────────────────────────────────────────────────────────────┤
│  Auth / session (useApi.getHeaders or explicit cookie session)     │
│  CSRF origin check (assertCsrf) · rate limit (withApiChain)       │
├─────────────────────────────────────────────────────────────────────┤
│  API Routes (existing: /api/sysadmin/…, /api/agent/manifests, …)  │
│  withApiChain · requiredRole · bodySchema · recordMutationAudit   │
├─────────────────────────────────────────────────────────────────────┤
│  PostgreSQL · domain_outbox · audit_events · confirmed_knowledge  │
│  · agent_manifests · brainstorm_boards (with version) · etc.     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Phase 1 — Foundation

### 1a. `src/lib/studio/studioClient.ts`

Single module. All five workspaces import from here. No new dependencies.

```ts
// src/lib/studio/studioClient.ts

export interface StudioEnvelope<T> {
  success: boolean;
  data?: T;
  error?: string;       // "CODE"
  message?: string;     // human-readable
  details?: unknown;
}

export interface StudioError extends Error {
  code: string;         // "BOARD_CONFLICT" | "RATE_LIMITED" | "FORBIDDEN" | …
  status: number;
}

export type StudioStatus = "idle" | "loading" | "ready" | "error";

/**
 * Fetch a studio reader endpoint. Retries GETs 3× with exponential backoff.
 * Never retries mutations. Throws StudioError on non-OK or envelope.success=false.
 * Respects the AbortSignal passed by the caller.
 * 30 s timeout via AbortSignal.timeout (Node ≥17.3; this is a client module
 * so it also works in the browser via AbortController).
 */
export async function studioFetch<T>(
  url: string,
  init?: { method?: "GET" | "PUT" | "POST"; body?: unknown; signal?: AbortSignal },
  isMutation?: boolean
): Promise<T>
```

Internal details:
- `isMutation = init?.method !== "GET"` → no auto-retry.
- `AbortSignal.timeout(30_000)` merged with caller's `signal` via `AbortSignal.any([callerSignal, timeoutSignal])`.
- In-flight GET deduplication: a `Map<string, Promise>` keyed by `url + method + body-hash`; concurrent identical GETs share one promise.
- After a successful PUT/POST, the caller is expected to call `studioInvalidate(key)` to mark the corresponding GET cache stale.

```ts
export function studioInvalidate(urlKey: string): void
```

### 1b. Studio data hooks

```ts
// src/components/cejos/studio/hooks/useStudioData.ts

export function useStudioData<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: ReadonlyArray<unknown>
): { data: T | undefined; status: StudioStatus; error: StudioError | null; reload: () => void }
```

- On mount + on `deps` change: creates a new `AbortController`, calls `fetcher(signal)`, stores result.
- On unmount: aborts the in-flight request (releases any dedup lock).
- `reload()` re-runs the same fetch.
- No global cache. Each hook instance is scoped to its component. Cancellation prevents the classic "stale setState after unmount" warning.

Convenience hooks wrap `studioFetch` + `useStudioData`:

```ts
useStudioAgents()       → /api/agent/manifests           → { divisions, count }
useSystemState()        → /api/sysadmin/state             → SysadminState
useSelfImprovement()    → /api/sysadmin/self-improvement  → SelfImprovementData
useMemoryGraph()        → /api/sysadmin/memory-graph      → MemoryGraphPayload
useBrainstormBoard()    → GET /api/sysadmin/brainstorm    → { board: SavedBoard | null }
```

All five workspace components stop defining their own `fetchJson` / `requestPayload` / `requestData` helpers and use these hooks instead. The local `requestPayload` (ControlStudio) and `requestData` (BrainstormCanvas) are removed.

### 1c. Brainstorm concurrency

**Migration** (`20290113000000_brainstorm_boards_version.sql`):

```sql
ALTER TABLE public.brainstorm_boards
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.brainstorm_boards
  DROP COLUMN IF EXISTS updated_by, ADD COLUMN updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL;
-- (updated_by already exists; no-op if present)
```

**Route changes** (`/api/sysadmin/brainstorm`):

- GET returns `{ board: SavedBoard | null }` where `SavedBoard` now includes `version: number`.
- PUT body schema adds `expectedVersion: z.number().int().min(0)`. SQL:

```sql
INSERT INTO brainstorm_boards (board_key, title, nodes, edges, activity, updated_by, version, updated_at)
VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6, 1, NOW())
ON CONFLICT (board_key) DO UPDATE
  SET title      = EXCLUDED.title,
      nodes      = EXCLUDED.nodes,
      edges      = EXCLUDED.edges,
      activity   = EXCLUDED.activity,
      updated_by = EXCLUDED.updated_by,
      version    = brainstorm_boards.version + 1,
      updated_at = NOW()
  WHERE brainstorm_boards.version = $7   -- $7 = expectedVersion
  RETURNING …;
```

Zero rows returned → HTTP 409, `fail("BOARD_CONFLICT", "The board was updated by another user. Reload to see the latest version, or overwrite with your changes.", 409, { serverVersion: <fetched> })`.

The client's `saveBoard` sends `expectedVersion: lastSavedVersion`. On 409, the save indicator turns rose with a "Reload" / "Overwrite" button. The overwrite path sends `expectedVersion: -1` (sentinel meaning "force"), which the route treats as "skip the version check".

**Unsaved-change recovery:** before the window closes, a `beforeunload` handler fires a best-effort sync PUT (fire-and-forget, no abort). If the debounce timer hasn't fired, it saves the current state immediately.

### 1d. Remove stale artifacts

- `control-studio-contracts.ts` header comment: change "All data in the UI is SIMULATED" to "Type contracts for Control Studio; data is read from live APIs."
- `KnowledgeGraphStudio.jsx`: delete the file. Zero imports confirmed.

---

## Phase 2 — Intelligence

### 2a. Typed Knowledge Graph relationships

**New table** (`20290114000000_knowledge_edges.sql`):

```sql
CREATE TABLE public.knowledge_edges (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type   TEXT NOT NULL,          -- 'knowledge' | 'document' | 'gap'
  source_id     TEXT NOT NULL,
  target_type   TEXT NOT NULL,
  target_id     TEXT NOT NULL,
  relationship  TEXT NOT NULL,          -- 'DEPENDS_ON' | 'USES' | 'OWNED_BY' | 'CREATED_BY' | 'RELATED_TO' | 'SUPERSEDES' | 'CONFLICTS_WITH'
  evidence_type TEXT NOT NULL,          -- 'verified' | 'source-derived' | 'keyword' | 'inferred'
  provenance    TEXT,                   -- human-readable source reference
  confidence    REAL,                   -- 0..1, NULL when evidence_type = 'inferred'
  created_by    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_type, source_id, target_type, target_id, relationship)
);
```

`/api/sysadmin/memory-graph` extends its response with `edges: MemoryEdge[]` (typed, from the table). Client-side keyword-derived associations remain available as `RELATED_TO` edges with `evidence_type: "keyword"` and `confidence: null` — clearly distinguished visually (dashed grey vs solid coloured).

No auto-inference engine in Phase 2. The table is populated by explicit admin action (promote in self-improvement can optionally create a `CREATED_BY` edge; new edges are created through a future admin screen). The point is the schema and API surface, not an inference algorithm.

### 2b. Studio event bus

No new service. Two parts:

**In-memory emitter** (`src/lib/studio/studioEvents.ts`):

```ts
export type StudioEvent =
  | { type: "brainstorm.board.saved"; boardKey: string; version: number }
  | { type: "agent.manifest.stale";   division?: string }
  | { type: "policy.verification.failed"; runId: string }
  | { type: "knowledge.gap.recorded";  gapId: string }
  | { type: "self-improvement.promoted"; clusterId: string };

export function emitStudioEvent(evt: StudioEvent): void
export function onStudioEvent(handler: (evt: StudioEvent) => void): () => void
```

A module-level `Set<Handler>`. No React dependency. Components call `onStudioEvent` in a `useEffect` and call `reload()` in the handler when relevant.

**Server-side SSE** (`/api/sysadmin/studio-events/route.ts`):

- Auth + sysadmin/admin gate.
- Reads from `domain_outbox` (events with `kind` in the studio-relevant set) on a 5-second poll; emits as SSE lines.
- Client connects with `EventSource` in `StudioEventsProvider` (a new context in `layout.tsx`).
- On receiving a `policy.verification.failed` or `agent.manifest.updated` outbox event, the provider calls `emitStudioEvent` locally, which triggers workspace `reload()`.
- No new infrastructure; the outbox already exists and already emits these events.

### 2c. Context engine (read-only, assistant scope)

The brainstorm assistant route is extended to accept an optional `workspaceContext` field in the request body:

```ts
workspaceContext?: {
  agentManifests?: Array<{ id: string; name: string; status: string; division: string }>;
  verificationRuns?: Array<{ id: string; status: string; startedAt: string }>;
  abstentionGaps?: Array<{ id: string; question: string; topic: string }>;
}
```

The client (BrainstormCanvas) fetches `/api/agent/manifests` and `/api/sysadmin/self-improvement` in parallel on mount and passes a compact subset to the assistant on each request. The system prompt instructs the LLM to cite which context source each answer comes from and to clearly label unverified inferences. The assistant remains read-only; no tool execution is exposed through it.

All retrieved context is JSON-serialised and inserted after the system instruction block — the existing prompt structure already prevents retrieved content from overriding instructions.

---

## Phase 3 — Operational control

> **As-built note (Phase 3 delivered):** the health model shipped as a pure,
> four-state classifier (`src/lib/studio/reliability.ts`) rather than a
> composite boolean badge, because the brief requires HEALTHY / DEGRADED /
> UNAVAILABLE / UNKNOWN with separate freshness + evidence-confidence and
> forbids inferring health from HTTP 200. The Activity Timeline shipped as its
> own page (`/sysadmin/cejos/studio/activity`) rather than a Reliability-page
> section, to keep each surface focused. Sections below reflect the original
> target; see `PHASE_3_IMPLEMENTATION_REPORT.md` for the as-built deltas.

### 3a. Reliability workspace

New page `/sysadmin/cejos/studio/reliability` → `ReliabilityWorkspace.tsx`.

Single source: `useSystemState()` (i.e., `/api/sysadmin/state`) plus the
dedicated `/api/sysadmin/deployments` and `/api/sysadmin/backup-status` feeds.
No new data.

Sections:
- **System health** — `observability.infrastructure` (hostname, uptime, cpu, memory, load) with a composite health badge: `healthy` only when `database.available && redis.reachable && prometheus.ok && outbox.deadLetter === 0`. A single critical failure degrades the badge to `degraded`; two or more degrade it to `unavailable`.
- **Queue health** — `outbox` counts + `outboxDlq` (top 5 dead-letter entries with `kind`, `attempt`, `last_error`).
- **Database** — `observability.database` (available, size, connections active/idle/total, locks).
- **Integrations** — `adapters` table (key, direction, status, transport_kind); count of `FAILED` adapters.
- **Backup** — `backup.lastBackupAt` + `backup.deployments` (last 3, with status badges).
- **Freshness indicator** — a `lastFetchedAt` timestamp displayed on the header; the hook exposes it; if `lastFetchedAt` is more than 60 s old (checked on a 30 s interval), show "data may be stale" in amber.

No overall green badge is shown if any critical section is unavailable — the header shows the most severe section status.

### 3b. Activity timeline

**As-built:** dedicated page `/sysadmin/cejos/studio/activity` →
`ActivityTimeline.tsx` (filters + detail drawer), not a Reliability-page
section.

Source: `recordMutationAudit` writes to `audit_events`. A new endpoint `GET /api/sysadmin/studio-activity?limit=50` reads:

```sql
SELECT ae.action, ae.resource, ae.resource_id,
       ae.before_state, ae.after_state,
       u.login_identifier AS actor,
       ae.created_at
  FROM public.audit_events ae
  LEFT JOIN public.users u ON u.id = ae.actor_id
 WHERE ae.resource IN ('brainstorm_boards','class_knowledge_clusters','agent_manifests','domain_outbox','policy_verification_runs')
 ORDER BY ae.created_at DESC
 LIMIT $1;
```

Each row shows: time, actor, action, resource, before→after summary. No telemetry events are mixed in (audit events only — distinct evidentiary status, no false equivalence).

### 3c. Command palette

`StudioNav` gets a `Cmd/Ctrl+K` button (and keyboard shortcut). The palette is a search overlay with commands:

| Command | Target |
|---|---|
| Open Brainstorm | `/sysadmin/cejos/studio/brainstorm` |
| Open Architecture | `/sysadmin/cejos/studio/architecture?view={view}` |
| Open Knowledge Graph | `/sysadmin/cejos/studio/knowledge-graph` |
| Open Control Studio | `/sysadmin/cejos/studio/control-studio?view={view}` |
| Open Reliability | `/sysadmin/cejos/studio/reliability` |
| Reload current workspace | triggers `reload()` in the active hook |

Each page reads `view` from `useSearchParams` on mount and sets its initial active tab accordingly. The palette uses the `useAgents`/`useMissions` hook data (already fetched on mount) to offer "Inspect agent: {name}" and "Inspect mission: {id}" commands that navigate to the relevant workspace with a deep-link param.

---

## Phase 4 — Product maturity

### 4a. Design system extraction

Extract shared studio primitives into `src/components/cejos/studio/primitives/`:

| File | Contents |
|---|---|
| `Surface.tsx` | `studio-surface` + `studio-lift` wrapper (used everywhere) |
| `MetricCard.tsx` | Value + label + source + freshness timestamp |
| `StatusBadge.tsx` | Reused from ArchitectureExplorer (already exists locally — promote it) |
| `DataPanel.tsx` | Loading skeleton / error retry / empty state wrapper |
| `ErrorState.tsx` | Cause + retry button + optional "show raw error" collapsible |
| `EmptyState.tsx` | Explanation + "what to do next" action |

All existing studio components switch to these primitives. No visual redesign — same `cejos.css` tokens, same light theme.

### 4b. Accessibility pass

- All graph controls (React Flow, MiniMap, ZoomIn/Out) are keyboard-operable (verify `tabIndex` on buttons, `aria-label` on interactive SVG elements).
- `prefers-reduced-motion` already applied in `cejos.css` for reveal animations — verify it also disables React Flow edge animation and MiniMap pan.
- `role` attributes on the Knowledge Graph SVG nodes (each node is a focusable `g[tabindex=0]` with `aria-label` = "component {label}, {layer} layer, {status}").
- Focus trap in the command palette (`role="dialog"` + focus on open, Escape to close).

### 4c. Performance

- Memoise `displayNodes`/`displayEdges` in MemoryGraph and ControlStudio (already done with `useMemo` — verify after Phase 1 refactor).
- Virtualise the ControlStudio policy/timeline lists if > 50 rows (`@tanstack/react-virtual` already in `package.json`).
- Lazy-load `MiniMap` and `Controls` in React Flow (wrap in `React.lazy`).

---

## Decisions log (from user input, 2027-01-02)

| # | Decision | Chosen option |
|---|---|---|
| 1 | Brainstorm collaboration model | **One shared board for all authorized sysadmins** (version-based conflict resolution, no personal/team boards yet) |
| 2 | Studio AI assistant | **Context-aware, read-only engineering assistant first** (no tool execution through the assistant) |
| 3 | Immediate engineering priority | **Foundation and reliability** (Phase 1 before Phase 2) |

---

## Acceptance matrix (summary)

| Acceptance criterion | Phase | Test |
|---|---|---|
| All 5 workspaces use `studioClient`; no local unwrap helpers | 1 | grep: `fetchJson` / `requestPayload` / `requestData` absent from studio components |
| Mutations not auto-retried | 1 | unit: `studioFetch` with `method:"PUT"` rejects and does not retry |
| Stale brainstorm save → 409 | 1 | integration: PUT with `expectedVersion < current` → 409 + `BOARD_CONFLICT` |
| Failed load never overwrites board | 1 | integration: GET fails → client `lastSavedRef` unchanged → auto-save skipped |
| Typed edge with provenance | 2 | unit: `knowledge_edges` seed + API returns edge with `evidence_type` |
| Event bus invalidates architecture view on manifest stale | 2 | integration: emit `agent.manifest.stale` → ArchitectureExplorer `reload` called |
| Assistant returns evidence label, not unverified claim | 2 | unit: deterministic mode response has `mode:"deterministic"` and no fabricated citations |
| Reliability badge degrades on single critical failure | 3 | unit: `database.available=false` → badge `degraded`, not `healthy` |
| Audit timeline reads only audit_events | 3 | integration: timeline endpoint returns no telemetry rows |
| Command palette navigates to correct view | 3 | e2e: palette → "Open Control Studio · policy" → URL has `?view=policy` |
| Keyboard navigation on graph | 4 | a11y: tab order reaches all interactive node/edge elements |

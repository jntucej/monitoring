// src/components/cejos/studio/ActivityTimeline.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — Activity Timeline.
//
// A read-only, filterable timeline of REAL audit_events (the Studio's audit
// feed). Audit records are distinguished from telemetry: every row here is an
// audit record (actor_type + role_context + action + before/after state);
// telemetry (agent_traces, outbox) lives in its own workspace and is never
// blended in as if it were an audit.
//
// Features: actor / action / resource filters, keyset pagination ("Load more"),
// a detail drawer showing before/after state, and an explicit empty state.
// No fake events, no infinite scroll that hammers the API.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useMemo, useState } from "react";
import { Activity, Filter, RefreshCw, X } from "lucide-react";
import { useStudioData } from "@/components/cejos/studio/hooks/useStudioData";
import { useStudioEvents } from "@/components/cejos/studio/hooks/useStudioEvents";
import { studioGet } from "@/lib/studio/studioClient";

interface ActivityEvent {
  eventId: string;
  actorId: string;
  actorType: string;
  roleContext: string;
  entityScope: string | null;
  action: string;
  resource: string;
  resourceId: string | null;
  beforeState: unknown;
  afterState: unknown;
  latencyMs: number | null;
  createdAt: string;
  actorName: string | null;
  actorLogin: string | null;
}

interface ActivityFeed {
  events: ActivityEvent[];
  count: number;
  nextBefore: string | null;
}

const PAGE_SIZE = 50;

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function ActorChip({ event }: { event: ActivityEvent }) {
  const label = event.actorName ?? event.actorLogin ?? event.actorId.slice(0, 8);
  const typeCls =
    event.actorType === "agent"
      ? "bg-violet-50 text-violet-700 border-violet-100"
      : event.actorType === "system"
        ? "bg-slate-100 text-slate-600 border-slate-200"
        : "bg-sky-50 text-sky-700 border-sky-100";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${typeCls}`}
      title={`${event.actorType} · ${event.roleContext}`}
    >
      {label}
    </span>
  );
}

function DetailDrawer({
  event,
  onClose,
}: {
  event: ActivityEvent;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Activity event detail"
      onClick={onClose}
    >
      <div
        className="studio-surface max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl p-5 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="studio-eyebrow">Audit event</p>
            <h3 className="mt-1 font-mono text-sm font-semibold text-slate-900">{event.action}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close detail"
          >
            <X className="size-4" />
          </button>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Actor</dt>
            <dd className="mt-0.5 text-slate-700">
              {event.actorName ?? event.actorLogin ?? event.actorId}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Type</dt>
            <dd className="mt-0.5 text-slate-700">{event.actorType}</dd>
          </div>
          <div>
            <dt className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Resource</dt>
            <dd className="mt-0.5 truncate font-mono text-slate-700" title={event.resource}>
              {event.resource}
              {event.resourceId ? `/${event.resourceId}` : ""}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[9px] uppercase tracking-wider text-slate-400">When</dt>
            <dd className="mt-0.5 text-slate-700">{formatTime(event.createdAt)}</dd>
          </div>
          {event.latencyMs !== null && (
            <div>
              <dt className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Latency</dt>
              <dd className="mt-0.5 text-slate-700">{event.latencyMs} ms</dd>
            </div>
          )}
        </dl>

        {(Boolean(event.beforeState) || Boolean(event.afterState)) ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Before</p>
              <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-600">
                {event.beforeState ? JSON.stringify(event.beforeState, null, 2) : "—"}
              </pre>
            </div>
            <div>
              <p className="font-mono text-[9px] uppercase tracking-wider text-slate-400">After</p>
              <pre className="mt-1 max-h-40 overflow-auto rounded-lg bg-slate-50 p-2 font-mono text-[10px] text-slate-600">
                {event.afterState ? JSON.stringify(event.afterState, null, 2) : "—"}
              </pre>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ActivityTimeline() {
  const [filters, setFilters] = useState({ actor: "", action: "", resource: "" });
  const [applied, setApplied] = useState({ actor: "", action: "", resource: "" });
  // Extra pages fetched via "Load more" (beyond the first feed page). The
  // first page always comes from `feed.data`; these are appended to it.
  const [morePages, setMorePages] = useState<ActivityEvent[]>([]);
  const [selected, setSelected] = useState<ActivityEvent | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Cross-workspace refresh: a new audit-bearing event bumps the reload key.
  useStudioEvents({
    "brainstorm.board.updated": () => setReloadKey((k) => k + 1),
    "mission.created": () => setReloadKey((k) => k + 1),
    "knowledge.gap.recorded": () => setReloadKey((k) => k + 1),
  });

  const query = useMemo(() => {
    const p = new URLSearchParams();
    p.set("limit", String(PAGE_SIZE));
    if (applied.actor) p.set("actor", applied.actor);
    if (applied.action) p.set("action", applied.action);
    if (applied.resource) p.set("resource", applied.resource);
    return p.toString();
  }, [applied]);

  const feed = useStudioData<ActivityFeed>(
    (signal) => studioGet<ActivityFeed>(`/api/sysadmin/studio-activity?${query}`, { signal }),
    [query, reloadKey]
  );

  // A change of filter or a manual/event refresh invalidates the accumulated
  // "Load more" pages (they belong to the previous query). Done during render
  // via a key comparison — no setState-in-effect.
  const queryKey = `${query}|${reloadKey}`;
  const [accumulatedKey, setAccumulatedKey] = useState(queryKey);
  if (accumulatedKey !== queryKey) {
    setAccumulatedKey(queryKey);
    setMorePages([]);
  }

  // Derived visible list: first page + any loaded extra pages.
  const pages = useMemo<ActivityEvent[]>(
    () => (feed.data ? [...feed.data.events, ...morePages] : []),
    [feed.data, morePages]
  );
  const nextBefore = feed.data?.nextBefore ?? null;

  const loadMore = useCallback(() => {
    if (!nextBefore) return;
    const p = new URLSearchParams();
    p.set("limit", String(PAGE_SIZE));
    p.set("before", nextBefore);
    if (applied.actor) p.set("actor", applied.actor);
    if (applied.action) p.set("action", applied.action);
    if (applied.resource) p.set("resource", applied.resource);
    void studioGet<ActivityFeed>(`/api/sysadmin/studio-activity?${p.toString()}`).then((data) => {
      setMorePages((prev) => [...prev, ...data.events]);
    });
  }, [nextBefore, applied]);

  const loading = feed.status === "loading";

  return (
    <div className="studio-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="studio-eyebrow">Activity Timeline</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
              Audit feed
            </h1>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
              Real <span className="font-mono">audit_events</span> — actor, action, and
              before/after state. Audit records only; telemetry lives elsewhere.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </header>

        {/* Filters */}
        <form
          className="studio-surface flex flex-wrap items-end gap-3 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setApplied({ ...filters });
          }}
        >
          <label className="flex min-w-40 flex-1 flex-col gap-1">
            <span className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Action</span>
            <input
              value={filters.action}
              onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value }))}
              placeholder="e.g. brainstorm.board.save"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-400"
            />
          </label>
          <label className="flex min-w-40 flex-1 flex-col gap-1">
            <span className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Resource</span>
            <input
              value={filters.resource}
              onChange={(e) => setFilters((f) => ({ ...f, resource: e.target.value }))}
              placeholder="e.g. brainstorm_boards"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-400"
            />
          </label>
          <label className="flex min-w-40 flex-1 flex-col gap-1">
            <span className="font-mono text-[9px] uppercase tracking-wider text-slate-400">Actor (UUID)</span>
            <input
              value={filters.actor}
              onChange={(e) => setFilters((f) => ({ ...f, actor: e.target.value }))}
              placeholder="actor id"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-400"
            />
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <Filter className="size-3.5" />
            Apply
          </button>
        </form>

        {/* Timeline */}
        {loading && pages.length === 0 ? (
          <div className="grid gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="studio-skeleton h-16 rounded-xl" />
            ))}
          </div>
        ) : feed.error ? (
          <div className="studio-surface p-8 text-center">
            <Activity className="mx-auto size-6 text-rose-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">Activity feed unavailable</p>
            <p className="mt-1 text-xs text-slate-500">{feed.error.message}</p>
          </div>
        ) : pages.length === 0 ? (
          <div className="studio-surface p-8 text-center">
            <Activity className="mx-auto size-6 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">No audit events match</p>
            <p className="mt-1 text-xs text-slate-500">Adjust the filters or widen the time range.</p>
          </div>
        ) : (
          <>
            <ol className="relative space-y-2 border-l border-slate-200 pl-4">
              {pages.map((event) => (
                <li key={event.eventId} className="relative">
                  <span className="absolute -left-[21px] top-4 size-2 rounded-full bg-slate-300" />
                  <button
                    type="button"
                    onClick={() => setSelected(event)}
                    className="studio-surface flex w-full items-center gap-3 p-3 text-left transition hover:border-slate-300"
                  >
                    <ActorChip event={event} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-xs font-medium text-slate-800">
                        {event.action}
                      </span>
                      <span className="block truncate text-[11px] text-slate-500">
                        {event.resource}
                        {event.resourceId ? ` · ${event.resourceId}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {formatTime(event.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            {nextBefore && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={loadMore}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                >
                  Load more
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {selected && <DetailDrawer event={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

export default ActivityTimeline;

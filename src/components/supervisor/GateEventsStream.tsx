"use client";

/**
 * Part 9 — Live gate operations stream.
 *
 * Real gate events from the existing gate-monitoring system
 * (GET /api/supervisor/gates/events ← movement_logs), server-side filtered.
 * A gate entry/exit event is a verification event — never conflated with
 * shift attendance or a verified live location. Clicking a row expands the
 * full authorized record.
 */

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { ChevronDown, Radio } from "lucide-react";

interface GateEvent {
  event_id: string;
  gate: string | null;
  gate_code: string | null;
  direction: string;
  timestamp: string;
  person_name: string | null;
  person_code: string | null;
  person_role: string | null;
  source_device: string | null;
  verification: string;
  incident_id: string | null;
}

interface GateEventsResponse {
  data: {
    events: GateEvent[];
    appliedFilters: Record<string, unknown>;
    count: number;
  };
}

export function GateEventsStream() {
  const [gate, setGate] = useState("all");
  const [direction, setDirection] = useState("all");
  const [eventRole, setEventRole] = useState("all");
  const [range, setRange] = useState("24h");

  const qs = useMemo(() => {
    const p = new URLSearchParams({ range });
    if (gate !== "all") p.set("gate_id", gate);
    if (direction !== "all") p.set("direction", direction.toUpperCase());
    if (eventRole !== "all") p.set("role", eventRole);
    return p.toString();
  }, [gate, direction, eventRole, range]);

  const { data, loading, error, refresh } = useApiResource<GateEventsResponse>(
    `/api/supervisor/gates/events?${qs}`,
    { ttlMs: 30_000 }
  );
  usePolling(refresh, { intervalMs: 60_000 });

  const events = data?.data.events ?? [];

  // Gate options come from the live gate board (real data only).
  const gates = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of events) if (e.gate_code) map.set(e.gate_code, e.gate ?? e.gate_code);
    return Array.from(map.entries());
  }, [events]);

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Gate Operations</h1>
          <p className="text-xs text-text-muted">
            Live entry/exit events · {events.length} in window
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <select
            value={gate}
            onChange={(e) => setGate(e.target.value)}
            className="surface-card min-h-8 bg-bg-surface px-2 py-1 text-xs"
            aria-label="Filter by gate"
          >
            <option value="all">All gates</option>
            {gates.map(([code, name]) => (
              <option key={code} value={code}>
                {name} ({code})
              </option>
            ))}
          </select>
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
            className="surface-card min-h-8 bg-bg-surface px-2 py-1 text-xs"
            aria-label="Filter by direction"
          >
            <option value="all">In + Out</option>
            <option value="IN">Entry</option>
            <option value="OUT">Exit</option>
          </select>
          <select
            value={range}
            onChange={(e) => setRange(e.target.value)}
            className="surface-card min-h-8 bg-bg-surface px-2 py-1 text-xs"
            aria-label="Time range"
          >
            <option value="1h">Last hour</option>
            <option value="6h">Last 6h</option>
            <option value="24h">Last 24h</option>
            <option value="7d">Last 7 days</option>
          </select>
        </div>
      </header>

      {error ? (
        <EmptyState
          title="Gate activity unavailable"
          description="The gate event stream could not be loaded."
          action={
            <button
              type="button"
              onClick={refresh}
              className="min-h-9 rounded-md bg-action-primary px-3 text-xs font-semibold text-white"
            >
              Retry
            </button>
          }
        />
      ) : loading && events.length === 0 ? (
        <ListSkeleton rows={8} />
      ) : events.length === 0 ? (
        <EmptyState
          title="No gate events in this window"
          description="No entry/exit events match the current filters."
          reason="filtered_out"
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
          <ul className="divide-y divide-border">
            {events.slice(0, 100).map((e) => (
              <li key={e.event_id} className="flex items-center gap-3 p-3 text-xs">
                <Radio
                  className={`size-4 shrink-0 ${
                    e.direction === "IN" ? "text-action-primary" : "text-action-warning"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-text-primary">
                    {e.direction === "IN" ? "Entry" : "Exit"} · {e.gate ?? "Unknown gate"}
                    {e.gate_code ? ` (${e.gate_code})` : ""}
                  </p>
                  <p className="text-[10px] text-text-muted">
                    {e.person_name ?? "Unverified"}
                    {e.person_role ? ` · ${e.person_role}` : ""}
                    {e.source_device ? ` · device ${e.source_device}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[10px] text-text-muted">
                  {new Date(e.timestamp).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    e.verification === "verified"
                      ? "bg-emerald-500/10 text-emerald-600"
                      : "bg-action-warning/10 text-action-warning"
                  }`}
                >
                  {e.verification}
                </span>
                {e.incident_id ? (
                  <ChevronDown className="size-3.5 shrink-0 text-action-danger" aria-hidden />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

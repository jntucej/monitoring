"use client";

import { useEffect, useState, useCallback } from "react";

/**
 * Sentinel security-incident dashboard — live.
 *
 * Reads the real security_incidents table via /api/sysadmin/sentinel/incidents
 * and can trigger a deterministic sweep via /api/sysadmin/sentinel/sweep.
 * No mock data: when the queue is empty the UI says so.
 */

interface Incident {
  id: string;
  severity: string;
  status: string;
  title: string;
  summary?: string | null;
  source_entity?: string | null;
  detected_by?: string;
  first_seen_at?: string;
  last_seen_at?: string;
  occurrence_count?: number;
  acknowledged_by_name?: string | null;
}

type Filters = { status: string; severity: string };

const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"] as const;
const STATUSES = ["OPEN", "ACKNOWLEDGED", "INVESTIGATING", "MITIGATED", "RESOLVED", "CLOSED"] as const;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message ?? body?.error ?? `HTTP ${res.status}`);
  }
  return (body?.data ?? body) as T;
}

export function SentinelSysAdminDashboard() {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({ status: "", severity: "" });
  const [selected, setSelected] = useState<Incident | null>(null);
  const [sweeping, setSweeping] = useState(false);
  const [sweepResult, setSweepResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (filters.status) qs.set("status", filters.status);
      if (filters.severity) qs.set("severity", filters.severity);
      const data = await api<{ rows: Incident[] }>(
        `/api/sysadmin/sentinel/incidents?${qs.toString()}`
      );
      setIncidents(data.rows ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = useCallback(
    async (action: "acknowledge" | "resolve" | "close", id: string) => {
      await api(`/api/sysadmin/sentinel/incidents`, {
        method: "POST",
        body: JSON.stringify({ action, id }),
      });
      void load();
    },
    [load]
  );

  const runSweep = useCallback(async () => {
    setSweeping(true);
    setSweepResult(null);
    try {
      const r = await api<{ fired: Array<{ rule: string; incident_id: string; title: string }>; evaluated: number }>(
        "/api/sysadmin/sentinel/sweep"
      );
      setSweepResult(
        r.fired.length > 0
          ? `Sweep fired ${r.fired.length} incident(s): ${r.fired.map((f) => f.rule).join(", ")}`
          : `Sweep evaluated ${r.evaluated} active rules; none fired.`
      );
      void load();
    } catch (e) {
      setSweepResult(e instanceof Error ? e.message : String(e));
    } finally {
      setSweeping(false);
    }
  }, [load]);

  const openCount = incidents.filter((i) => i.status === "OPEN").length;
  const criticalCount = incidents.filter((i) => i.severity === "CRITICAL" && i.status !== "CLOSED").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">Sentinel — Security Incidents</h2>
          <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-text-muted">
            {openCount} open · {criticalCount} critical
          </span>
        </div>
        <button
          onClick={() => void runSweep()}
          disabled={sweeping}
          className="rounded-md bg-action-primary px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {sweeping ? "Sweeping…" : "Run Security Sweep"}
        </button>
      </div>

      {sweepResult && (
        <div className="rounded-md border border-border bg-surface-muted p-2 text-xs text-text-muted">{sweepResult}</div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filters.severity}
          onChange={(e) => setFilters((f) => ({ ...f, severity: e.target.value }))}
          className="rounded-md border border-border bg-surface px-2 py-1 text-sm"
        >
          <option value="">All severities</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          className="rounded-md border border-border bg-surface px-2 py-1 text-sm"
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {error && <div className="rounded-md border border-action-warning/40 bg-action-warning/10 p-3 text-sm text-action-warning">{error}</div>}

      {loading ? (
        <div className="rounded-md border border-border bg-surface p-6 text-center text-sm text-text-muted">Loading incidents…</div>
      ) : incidents.length === 0 ? (
        <div className="rounded-md border border-border bg-surface p-6 text-center text-sm text-text-muted">
          No security incidents match the current filters. Run a sweep to evaluate the active rules.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-text-muted">
                <th className="px-3 py-2">Severity</th>
                <th className="px-3 py-2">Title</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Detected</th>
                <th className="px-3 py-2">Last seen</th>
                <th className="px-3 py-2">Count</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {incidents.map((i) => (
                <tr key={i.id} className="border-b border-border/50 last:border-0">
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      i.severity === "CRITICAL" ? "bg-red-500/15 text-red-600"
                        : i.severity === "HIGH" ? "bg-orange-500/15 text-orange-600"
                        : i.severity === "MEDIUM" ? "bg-amber-500/15 text-amber-600"
                        : "bg-slate-500/15 text-slate-600"
                    }`}>
                      {i.severity}
                    </span>
                  </td>
                  <td className="max-w-md px-3 py-2">{i.title}</td>
                  <td className="px-3 py-2 text-text-muted">{i.source_entity ?? "—"}</td>
                  <td className="px-3 py-2 text-text-muted">{i.detected_by ?? "—"}</td>
                  <td className="px-3 py-2 text-text-muted">{i.last_seen_at ? new Date(i.last_seen_at).toLocaleString() : "—"}</td>
                  <td className="px-3 py-2 text-text-muted">{i.occurrence_count ?? 1}×</td>
                  <td className="px-3 py-2 text-text-muted">{i.status}</td>
                  <td className="px-3 py-2 text-right">
                    {i.status === "OPEN" && (
                      <button onClick={() => void act("acknowledge", i.id)} className="rounded px-2 py-1 text-xs font-medium ring-1 ring-border hover:bg-surface-muted">
                        Ack
                      </button>
                    )}
                    {i.status !== "CLOSED" && i.status !== "RESOLVED" && (
                      <button onClick={() => void act("resolve", i.id)} className="ml-1 rounded px-2 py-1 text-xs font-medium ring-1 ring-border hover:bg-surface-muted">
                        Resolve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="rounded-md border border-border bg-surface-muted p-3 text-sm">
          <div className="mb-2 font-medium">{selected.title}</div>
          <div className="text-xs text-text-muted">
            Incident {selected.id} · {selected.summary ?? "no summary"}
          </div>
        </div>
      )}
    </div>
  );
}

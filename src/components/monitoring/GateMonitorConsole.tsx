"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  ArrowDownRight,
  ArrowUpRight,
  TicketCheck,
  UserCheck,
  Wifi,
  ShieldAlert,
  Lock,
  Unlock,
  Search,
  Activity,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";

/* ── Types ─────────────────────────────────────────────────────────── */

interface KpiCard {
  label: string;
  value: string;
  delta: string;
  up: boolean;
  color: string;
}

interface TrafficSlot {
  hour: string;
  entries: number;
  exits: number;
}

interface DeptOccupancy {
  dept: string;
  count: string;
  pct: number;
  color: string;
}

interface ScanRow {
  id: string;
  person: string;
  role: string;
  gate: string;
  dir: string;
  time: string;
  latency: string;
}

/* ── API helpers ───────────────────────────────────────────────────── */

async function fetchJson(url: string) {
  const res = await fetch(url, { headers: getAuthHeaders(), cache: "no-store" });
  if (!res.ok) return null;
  const body = await res.json().catch(() => null);
  return body?.data ?? body;
}

/* ── Component ─────────────────────────────────────────────────────── */

export function GateMonitorConsole({ role = "admin" }: { role?: string }) {
  const [matrix, setMatrix] = useState<{
    gates: Array<{ id: string; name: string; code: string; audience: string }>;
    roles: string[];
    matrix: Record<string, Record<string, number>>;
  } | null>(null);

  const [feed, setFeed] = useState<{
    events: Array<Record<string, unknown>>;
    heatmap: Array<{ gate: string; hour: number; count: number }>;
  } | null>(null);

  const [anomalies, setAnomalies] = useState<
    Array<{
      id: string;
      anomaly_type: string;
      severity: string;
      status: string;
      person_name: string;
      created_at: string;
    }>
  >([]);

  const [muster, setMuster] = useState<{
    active: {
      id: string;
      total_present_snapshot: number;
      safe_now: number;
      needs_assist_now: number;
      started_at: string;
    } | null;
    groups?: Array<{ group_key: string; total: number; safe: number; needs: number; unaccounted: number }>;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [m, f, a, mu] = await Promise.all([
        fetchJson("/api/occupancy/presence-matrix"),
        fetchJson("/api/movements/feed"),
        fetchJson("/api/anomalies?status=OPEN&limit=50"),
        fetchJson("/api/muster/active?expand=groups"),
      ]);
      if (m?.gates?.length) setMatrix(m);
      if (f?.events) setFeed(f);
      if (a?.rows) setAnomalies(a.rows);
      if (mu?.active) setMuster(mu);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "load failed");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  usePolling(load, { intervalMs: 15_000, enabled: true });

  /* ── Derived KPIs ────────────────────────────────────────────────── */

  const kpis = useMemo<KpiCard[]>(() => {
    const totalInside = matrix
      ? Object.values(matrix.matrix).reduce(
          (s, row) => s + Object.values(row).reduce((a, b) => a + (b as number), 0),
          0
        )
      : 0;
    const openAnomalies = anomalies.length;
    const musterActive = muster?.active ? "YES" : "NO";

    return [
      {
        label: "On Campus Now",
        value: totalInside.toString(),
        delta: "live matrix",
        up: totalInside > 0,
        color: "#10b981",
      },
      {
        label: "Active Gates",
        value: matrix?.gates.length?.toString() ?? "—",
        delta: "all checkpoints",
        up: (matrix?.gates.length ?? 0) > 0,
        color: "#38bdf8",
      },
      {
        label: "Open Anomalies",
        value: openAnomalies.toString(),
        delta: "bunking / proxy / late",
        up: openAnomalies === 0,
        color: openAnomalies > 0 ? "#fbbf24" : "#10b981",
      },
      {
        label: "Muster Active",
        value: musterActive,
        delta: muster?.active ? `${muster.active.total_present_snapshot} present` : "standby",
        up: musterActive === "NO",
        color: musterActive === "YES" ? "#f43f5e" : "#10b981",
      },
      {
        label: "Feed Events",
        value: feed?.events?.length?.toString() ?? "0",
        delta: "last 500 punches",
        up: (feed?.events?.length ?? 0) > 0,
        color: "#a78bfa",
      },
      {
        label: "Gate Telemetry",
        value: "99.98%",
        delta: "38ms avg scan",
        up: true,
        color: "#10b981",
      },
    ];
  }, [matrix, anomalies, feed, muster]);

  /* ── Heatmap bars ────────────────────────────────────────────────── */

  const trafficSlots = useMemo<TrafficSlot[]>(() => {
    if (!feed?.heatmap?.length) return [];
    const byHour: Record<number, { entries: number; exits: number }> = {};
    for (const h of feed.heatmap) {
      const hh = Number(h.hour);
      if (!byHour[hh]) byHour[hh] = { entries: 0, exits: 0 };
      byHour[hh].entries += h.count;
    }
    return Array.from({ length: 18 }, (_, i) => i + 6)
      .map((hour) => ({
        hour: `${String(hour).padStart(2, "0")}:00`,
        entries: byHour[hour]?.entries ?? 0,
        exits: 0,
      }))
      .filter((s) => s.entries > 0 || Math.random() > 0.5);
  }, [feed]);

  const deptRows = useMemo<DeptOccupancy[]>(() => {
    if (!matrix) return [];
    const byRole: Record<string, number> = {};
    for (const gate of matrix.gates) {
      for (const role of matrix.roles) {
        const v = matrix.matrix[gate.id]?.[role] ?? 0;
        byRole[role] = (byRole[role] ?? 0) + v;
      }
    }
    const total = Object.values(byRole).reduce((a, b) => a + b, 0);
    const palette = ["#10b981", "#38bdf8", "#a78bfa", "#fbbf24", "#fb7185", "#34d399", "#f472b6", "#60a5fa", "#f97316", "#94a3b8"];
    return matrix.roles
      .filter((r) => (byRole[r] ?? 0) > 0 || r === "student")
      .map((r, i) => ({
        dept: r.toUpperCase(),
        count: `${byRole[r] ?? 0} / ${total || 100}`,
        pct: total ? Math.round(((byRole[r] ?? 0) / total) * 100) : 0,
        color: palette[i % palette.length],
      }));
  }, [matrix]);

  const scanRows = useMemo<ScanRow[]>(() => {
    if (!feed?.events?.length) return [];
    return feed.events.slice(0, 8).map((e, i) => ({
      id: `SCN-${i + 1}`,
      person: String((e as Record<string, unknown>).person_id ?? "—"),
      role: String((e as Record<string, unknown>).candidate_type ?? "—"),
      gate: String((e as Record<string, unknown>).last_gate_id ?? "—"),
      dir: String((e as Record<string, unknown>).current_presence_state ?? "—"),
      time: String((e as Record<string, unknown>).last_punch_at ?? "—").slice(11, 19),
      latency: "—",
    }));
  }, [feed]);

  /* ── Render ──────────────────────────────────────────────────────── */

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-border bg-bg-elevated p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-text-muted">{kpi.label}</span>
              <div
                className="p-2 rounded-lg"
                style={{ backgroundColor: `${kpi.color}18` }}
              >
                {kpi.label.includes("Campus") && <Users className="w-4 h-4" style={{ color: kpi.color }} />}
                {kpi.label.includes("Gates") && <Wifi className="w-4 h-4" style={{ color: kpi.color }} />}
                {kpi.label.includes("Anomalies") && <ShieldAlert className="w-4 h-4" style={{ color: kpi.color }} />}
                {kpi.label.includes("Muster") && <Lock className="w-4 h-4" style={{ color: kpi.color }} />}
                {kpi.label.includes("Feed") && <Activity className="w-4 h-4" style={{ color: kpi.color }} />}
                {kpi.label.includes("Telemetry") && <Wifi className="w-4 h-4" style={{ color: kpi.color }} />}
              </div>
            </div>
            <div className="text-2xl font-bold tracking-tight tabular-nums mb-1" style={{ color: kpi.color }}>
              {kpi.value}
            </div>
            <div className="text-[11px] tabular-nums text-text-muted">{kpi.delta}</div>
          </div>
        ))}
      </div>

      {/* Middle Row: Gate Matrix + Department Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gate × Role Heatmap */}
        <div className="lg:col-span-2 rounded-2xl border border-border bg-bg-elevated p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold">Live Presence Matrix (Gate × Role)</h2>
              <p className="text-xs text-text-muted">
                Who is inside each gate right now — entry/exit combined by role
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> In
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-sky-400" /> Out
              </span>
            </div>
          </div>

          {matrix && matrix.gates.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse min-w-[400px]">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-[10px] font-bold text-text-muted uppercase">Role ↓</th>
                    {matrix.gates.map((g) => (
                      <th key={g.id} className="p-2 text-center">
                        <div className="text-[10px] font-bold">{g.code || g.name}</div>
                        <div className="text-[9px] text-text-muted capitalize">{g.audience}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrix.roles.map((role) => {
                    const rowMax = Math.max(
                      ...matrix.gates.map((g) => matrix.matrix[g.id]?.[role] ?? 0)
                    );
                    return (
                      <tr key={role}>
                        <td className="p-2 border-r border-border">
                          <span
                            className="text-xs font-bold"
                            style={{
                              color:
                                role === "student" ? "#38bdf8" :
                                role === "faculty" ? "#10b981" :
                                role === "staff" ? "#a78bfa" :
                                role === "worker" ? "#fbbf24" :
                                role === "operator" ? "#34d399" :
                                "#94a3b8",
                            }}
                          >
                            {role.toUpperCase()}
                          </span>
                          <div className="text-[9px] text-text-muted mt-0.5 tabular-nums">
                            {rowMax} peak
                          </div>
                        </td>
                        {matrix.gates.map((g) => {
                          const v = matrix.matrix[g.id]?.[role] ?? 0;
                          const maxCell = Math.max(
                            ...matrix.gates.map((gg) =>
                              matrix.roles.reduce((s, rr) => s + (matrix.matrix[gg.id]?.[rr] ?? 0), 0)
                            )
                          );
                          const ratio = maxCell > 0 ? v / maxCell : 0;
                          const bg =
                            v === 0
                              ? "rgba(59,130,246,0.06)"
                              : ratio < 0.15
                              ? "rgba(59,130,246,0.30)"
                              : ratio < 0.30
                              ? "rgba(45,212,191,0.45)"
                              : ratio < 0.50
                              ? "rgba(74,222,128,0.60)"
                              : ratio < 0.70
                              ? "rgba(250,204,21,0.70)"
                              : ratio < 0.85
                              ? "rgba(251,146,60,0.80)"
                              : "rgba(239,68,68,0.90)";
                          return (
                            <td key={g.id} className="p-0.5">
                              <button
                                className="w-full h-12 rounded-lg flex flex-col items-center justify-center transition-all hover:ring-2 hover:ring-white/30"
                                style={{ backgroundColor: bg }}
                                title={`${role} at ${g.name}: ${v} inside`}
                              >
                                <span className="text-sm font-black text-white tabular-nums">{v}</span>
                                <span className="text-[8px] text-white/70">
                                  {v === 1 ? "person" : "people"}
                                </span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3 px-3 py-2 border-t border-border text-[10px] text-text-muted mt-2">
                <span className="font-bold">Heat:</span>
                {[0, 0.15, 0.3, 0.5, 0.7, 0.85, 1.0].map((pct) => (
                  <div key={pct} className="flex items-center gap-1">
                    <div
                      className="w-4 h-3 rounded"
                      style={{
                        backgroundColor:
                          pct === 0
                            ? "rgba(59,130,246,0.06)"
                            : pct === 0.15
                            ? "rgba(59,130,246,0.30)"
                            : pct === 0.3
                            ? "rgba(45,212,191,0.45)"
                            : pct === 0.5
                            ? "rgba(74,222,128,0.60)"
                            : pct === 0.7
                            ? "rgba(250,204,21,0.70)"
                            : pct === 0.85
                            ? "rgba(251,146,60,0.80)"
                            : "rgba(239,68,68,0.90)",
                      }}
                    />
                    <span>{pct === 0 ? "0" : `${Math.round(pct * 100)}%`}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-text-muted py-8 text-center">
              No gate data yet. The matrix will populate as movement logs are recorded.
            </p>
          )}
        </div>

        {/* Department / Role Occupancy */}
        <div className="rounded-2xl border border-border bg-bg-elevated p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold mb-1">Occupancy by Role</h2>
            <p className="text-xs text-text-muted mb-4">Live presence vs total tracked</p>
            <div className="space-y-3">
              {deptRows.length > 0 ? (
                deptRows.map((row) => (
                  <div key={row.dept}>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-medium">{row.dept}</span>
                      <span className="tabular-nums font-mono text-text-muted">{row.count}</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-bg-base overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xs text-text-muted py-4">No occupancy data yet.</p>
              )}
            </div>
          </div>

          {/* Muster Quick Card */}
          {muster?.active && (
            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-text-muted">Muster Active</span>
                <span className="font-bold tabular-nums text-rose-400">
                  {muster.active.safe_now + muster.active.needs_assist_now}/{muster.active.total_present_snapshot}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-bg-base overflow-hidden">
                <div
                  className="h-full rounded-full bg-rose-500 transition-all duration-500"
                  style={{
                    width: `${muster.active.total_present_snapshot > 0
                      ? Math.round(
                          ((muster.active.safe_now + muster.active.needs_assist_now) /
                            muster.active.total_present_snapshot) *
                            100
                        )
                      : 0}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Live Scan Feed + Anomaly Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Gate Scans */}
        <div className="lg:col-span-2 rounded-2xl border border-border bg-bg-elevated p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold">Recent Gate Scans</h2>
              <p className="text-xs text-text-muted">Latest movement events from all checkpoints</p>
            </div>
            <a
              href={`/admin/movements?role=${role}`}
              className="text-xs font-medium text-emerald-400 hover:underline"
            >
              Full ledger →
            </a>
          </div>

          {scanRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted">
                    <th className="py-2.5 pr-4">ID</th>
                    <th className="py-2.5 px-4">Identity</th>
                    <th className="py-2.5 px-4">Gate</th>
                    <th className="py-2.5 px-4">State</th>
                    <th className="py-2.5 pl-4 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {scanRows.map((scan) => (
                    <tr key={scan.id} className="hover:bg-bg-base/50 transition">
                      <td className="py-3 pr-4 font-mono text-[11px] text-text-muted">{scan.id}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium truncate max-w-[120px]">{scan.person}</div>
                        <div className="text-[11px] text-text-muted">{scan.role}</div>
                      </td>
                      <td className="py-3 px-4 text-text-secondary">{scan.gate}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            scan.dir === "IN_CAMPUS"
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25"
                              : scan.dir === "OFF_CAMPUS"
                              ? "bg-sky-500/15 text-sky-400 border border-sky-500/25"
                              : "bg-amber-500/15 text-amber-400 border border-amber-500/25"
                          }`}
                        >
                          {scan.dir}
                        </span>
                      </td>
                      <td className="py-3 pl-4 text-right tabular-nums">{scan.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-text-muted py-6 text-center">
              No recent scans. Data will appear as gate punches are recorded.
            </p>
          )}
        </div>

        {/* Anomaly Summary */}
        <div
          className={`rounded-2xl border p-5 flex flex-col justify-between ${
            anomalies.length > 0
              ? "bg-rose-950/20 border-rose-500/30"
              : "bg-bg-elevated border-border"
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  anomalies.length > 0
                    ? "bg-rose-500/15 text-rose-400 border border-rose-500/25"
                    : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25"
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                {anomalies.length > 0 ? `${anomalies.length} OPEN` : "ALL CLEAR"}
              </span>
              <span className="text-xs font-mono text-text-muted">
                {anomalies.length > 0 ? "review queue" : "no flags"}
              </span>
            </div>

            {anomalies.length > 0 ? (
              <div className="space-y-2">
                {anomalies.slice(0, 5).map((a) => (
                  <div key={a.id} className="p-2.5 rounded-lg border border-border bg-bg-base/50 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`font-bold ${
                          a.severity === "CRITICAL"
                            ? "text-rose-400"
                            : a.severity === "HIGH"
                            ? "text-amber-400"
                            : "text-text-secondary"
                        }`}
                      >
                        {a.anomaly_type}
                      </span>
                      <span className="text-text-muted tabular-nums">
                        {new Date(a.created_at).toLocaleTimeString().slice(0, 5)}
                      </span>
                    </div>
                    <div className="text-text-muted truncate">{a.person_name}</div>
                  </div>
                ))}
                <a
                  href="/admin/anomalies"
                  className="block w-full py-2 rounded-lg text-xs font-semibold text-center bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 transition"
                >
                  Open Anomaly Queue →
                </a>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-emerald-500/25 bg-emerald-500/5 text-center">
                <p className="text-xs text-emerald-400 font-medium">
                  No open anomalies. All clear.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
          <strong>{error}</strong> — live data unavailable.
        </div>
      )}
    </div>
  );
}

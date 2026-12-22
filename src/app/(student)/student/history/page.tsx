"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, Loader2, Filter, X, AlertCircle, RefreshCcw } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  Cell,
} from "recharts";
import type { Scan } from "@/lib/types";
import { useApi } from "@/hooks/useApi";
import { useAuthStore } from "@/stores/authStore";
import { ActiveFilterBar } from "@/components/shared/ActiveFilterBar";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DonutStat } from "@/components/shared/infographics";

export default function StudentHistoryPage() {
const api = useApi();

  const [scans, setScans] = useState<Scan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "IN" | "OUT">("ALL");
  // Contextual in-page filters driven by the infographics: clicking a day on the
  // trend chart or a gate in the activity list narrows the scan log below.
  const [dayFilter, setDayFilter] = useState<string | null>(null); // ISO day key
  const [gateFilter, setGateFilter] = useState<string | null>(null);

  const cancelledRef = useRef(false);
  const loadHistoryRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    cancelledRef.current = false;
    const loadHistory = async () => {
      if (cancelledRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const auth = useAuthStore.getState();
        const roll = auth?.user?.uniqueId;
        if (!roll) {
          setLoading(false);
          setError(null);
          return;
        }
        const res = await fetch(`/api/persons/${encodeURIComponent(roll)}/history?limit=200`, {
          headers: api.getHeaders(),
          cache: "no-store",
        });
        if (cancelledRef.current) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (cancelledRef.current) return;
        setScans(Array.isArray(json?.data?.history) ? json.data.history : []);
        setLoading(false);
        setError(null);
      } catch {
        if (cancelledRef.current) return;
        setLoading(false);
        setError("Could not load your gate history.");
      }
    };
    void loadHistory();
    loadHistoryRef.current = loadHistory;
    return () => {
      cancelledRef.current = true;
    };
  }, []);


  const inCount = scans.filter((s) => s.direction === "IN").length;
  const outCount = scans.length - inCount;
  const gateCounts = new Map<string, number>();
  for (const s of scans) {
    const gate = s.locationName || "Unknown gate";
    gateCounts.set(gate, (gateCounts.get(gate) ?? 0) + 1);
  }
  const gateBars = Array.from(gateCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, value]) => ({ label, value, tone: "info" as const }));

  // Daily IN/OUT trend (last 7 days that have data). Drives the gate-monitoring
  // infographic; real scan timestamps only — no fabricated series. Kept with the
  // ISO day key so a bar can be clicked to filter the scan log below.
  const dailyTrend = useMemo(() => {
    const byDay = new Map<string, { in: number; out: number; day: string }>();
    for (const s of scans) {
      const key = new Date(s.timestamp).toISOString().slice(0, 10);
      const rec = byDay.get(key) ?? { in: 0, out: 0, day: key };
      if (s.direction === "IN") rec.in += 1;
      else rec.out += 1;
      byDay.set(key, rec);
    }
    return Array.from(byDay.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .slice(-7)
      .map(([key, v]) => ({
        key,
        day: new Date(v.day).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        in: v.in,
        out: v.out,
      }));
  }, [scans]);

  const clearDayFilter = () => setDayFilter(null);
  const clearGateFilter = () => setGateFilter(null);

  const filtered = useMemo(() => {
    let list = filter === "ALL" ? scans : scans.filter((s) => s.direction === filter);
    if (dayFilter) {
      list = list.filter((s) => new Date(s.timestamp).toISOString().slice(0, 10) === dayFilter);
    }
    if (gateFilter) {
      list = list.filter((s) => (s.locationName || "Unknown gate") === gateFilter);
    }
    return list;
  }, [scans, filter, dayFilter, gateFilter]);


  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Gate Scan History</h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Complete log of your campus gate entries (IN) and exits (OUT).
          </p>
        </div>
        <div className="surface-card flex flex-wrap items-center gap-1 bg-bg-surface p-1">
          {(["ALL", "IN", "OUT"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`min-h-11 inline-flex items-center justify-center px-3 py-1 text-sm rounded-md transition ${
                filter === f
                  ? "bg-action-primary text-white"
                  : "text-text-muted hover:text-white"
              }`}
            >
              {f}
            </button>
          ))}
          <button
            onClick={() => {
              const auth = useAuthStore.getState();
              const roll = auth?.user?.uniqueId;
              if (roll) {
                window.open(`/api/persons/${encodeURIComponent(roll)}/history/csv`, "_blank");
              }
            }}
            className="min-h-11 inline-flex items-center justify-center px-3 py-1 text-sm rounded-md transition text-text-muted hover:text-white"
          >
            Export CSV
          </button>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Student"
        purpose="Audit chronological campus gate check-ins and check-outs verified by physical gate scanners"
        contextLabel="Gate Scan Records"
        statusPill={loading ? "Scanning…" : `${scans.length} scans logged`}
        statusSummary={
          scans.length > 0
            ? `Showing ${filtered.length} of ${scans.length} campus turnstile and gate scan events.`
            : "No gate scan records logged yet for your student identity."
        }
        why="Gate scan stamps prove physical presence on campus and determine curfew compliance as well as pass closure."
        primaryAction={{ label: "Active Gate Passes", href: "/student/passes" }}
        secondaryAction={{ label: "Attendance Calendar", href: "/student/attendance-calendar" }}
      />

      {scans.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DonutStat
            label="Scans by direction"
            centerTop={scans.length}
            centerBottom="scans"
            href="/student/history"
            segments={[
              { label: "Entry (IN)", value: inCount, hex: "var(--action-success, #10b981)" },
              { label: "Exit (OUT)", value: outCount, hex: "var(--action-danger, #ef4444)" },
            ]}
            sub={`${inCount} entries · ${outCount} exits recorded`}
          />
          <div className="rounded-xl border border-border bg-bg-base p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium text-text-muted">Activity by gate</p>
              {gateFilter && (
                <button
                  type="button"
                  onClick={clearGateFilter}
                  className="inline-flex items-center gap-1 rounded border border-action-primary/30 bg-action-primary/10 px-2 py-0.5 text-[10px] font-medium text-action-primary hover:bg-action-primary/20"
                >
                  <X className="h-2.5 w-2.5" /> Clear gate
                </button>
              )}
            </div>
            {gateBars.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-text-muted">No gate scans recorded yet.</p>
            ) : (
              <ul className="mt-1 space-y-1.5">
                {gateBars.map((g) => {
                  const max = Math.max(1, ...gateBars.map((x) => x.value));
                  const active = gateFilter === g.label;
                  return (
                    <li key={g.label}>
                      <button
                        type="button"
                        onClick={() => setGateFilter((prev) => (prev === g.label ? null : g.label))}
                        className={`group w-full rounded-md border px-2.5 py-1.5 text-left transition ${
                          active
                            ? "border-action-primary/40 bg-action-primary/10"
                            : "border-transparent hover:border-border hover:bg-bg-elevated"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="min-w-0 truncate text-text-secondary">{g.label}</span>
                          <span className="shrink-0 tabular-nums font-semibold text-text-primary">{g.value}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
                          <div
                            className={`h-full rounded-full transition-all ${active ? "bg-action-primary" : "bg-bg-surface"}`}
                            style={{ width: `${Math.round((g.value / max) * 100)}%` }}
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {!loading && dailyTrend.length > 0 && (
            <div className="rounded-xl border border-border bg-bg-base p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-text-muted">
                  Gate movement — last {dailyTrend.length} days
                </p>
                {dayFilter && (
                  <button
                    type="button"
                    onClick={clearDayFilter}
                    className="inline-flex items-center gap-1 rounded border border-action-primary/30 bg-action-primary/10 px-2 py-0.5 text-[10px] font-medium text-action-primary hover:bg-action-primary/20"
                  >
                    <X className="h-2.5 w-2.5" /> Clear day
                  </button>
                )}
              </div>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailyTrend}
                    margin={{ top: 4, right: 8, left: -16, bottom: 4 }}
                    barCategoryGap="24%"
                    onClick={(state) => {
                      const idx = (state as { activeTooltipIndex?: number })?.activeTooltipIndex;
                      if (idx == null || !dailyTrend[idx]) return;
                      const key = dailyTrend[idx].key;
                      setDayFilter((prev) => (prev === key ? null : key));
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 10, fill: "var(--text-muted, #94a3b8)" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: "var(--text-muted, #94a3b8)" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        fontSize: 11,
                        borderRadius: 8,
                        border: "1px solid var(--border, #e2e8f0)",
                        background: "var(--bg-surface, #fff)",
                        color: "var(--text-primary, #0f172a)",
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: 11 }}
                      formatter={(v) => (v === "in" ? "IN (entry)" : "OUT (exit)")}
                    />
                    <Bar dataKey="in" stackId="a" fill="var(--action-success, #10b981)" radius={[0, 0, 0, 0]}>
                      {dailyTrend.map((d, i) => (
                        <Cell key={i} fillOpacity={dayFilter && dayFilter !== d.key ? 0.25 : 1} />
                      ))}
                    </Bar>
                    <Bar dataKey="out" stackId="a" fill="var(--action-danger, #ef4444)" radius={[4, 4, 0, 0]}>
                      {dailyTrend.map((d, i) => (
                        <Cell key={i} fillOpacity={dayFilter && dayFilter !== d.key ? 0.25 : 1} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="bg-bg-surface rounded-xl border border-border overflow-hidden">
        <ActiveFilterBar
          chips={[
            filter !== "ALL"
              ? {
                  key: "direction",
                  label: "Direction",
                  value: filter,
                  onRemove: () => setFilter("ALL"),
                }
              : null,
            dayFilter
              ? {
                  key: "day",
                  label: "Date",
                  value: new Date(dayFilter).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
                  onRemove: clearDayFilter,
                }
              : null,
            gateFilter
              ? {
                  key: "gate",
                  label: "Gate",
                  value: gateFilter,
                  onRemove: clearGateFilter,
                }
              : null,
          ].filter(Boolean) as { key: string; label: string; value: string; onRemove: () => void }[]}
          shownCount={filtered.length}
          totalCount={scans.length}
          onClearAll={() => {
            setFilter("ALL");
            clearDayFilter();
            clearGateFilter();
          }}
          noun="scans"
        />

      {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-text-muted text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading history…
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <AlertCircle className="size-5 mx-auto text-action-danger mb-2" />
            <p className="text-sm text-text-muted">{error}</p>
            <button
              onClick={() => { loadHistoryRef.current?.(); }}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:text-action-primary/80"
            >
              <RefreshCcw className="w-3 h-3" /> Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-text-muted">
            <Filter className="size-5 mx-auto opacity-40 mb-2" />
            No scans match this filter.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filtered.map((s) => {
              const isIn = s.direction === "IN";
              return (
                <div key={s.id} className="p-4 flex items-center gap-3">
                  <div className={`size-5 rounded-lg flex items-center justify-center ${isIn ? "bg-emerald-500/10 text-action-success" : "bg-rose-500/10 text-action-danger"}`}>
                    {isIn ? <ArrowRight className="w-5 h-5" /> : <ArrowLeft className="w-5 h-5" />}
                  </div>
                  <div className="flex-1">
                    <p className={`font-medium ${isIn ? "text-action-success" : "text-action-danger"}`}>
                      {isIn ? "Entry" : "Exit"} {s.reason ? `(${s.reason})` : ""}
                    </p>
                    <p className="text-xs text-text-muted mt-0.5">
                      {s.locationName} {s.operatorName ? `• Operator: ${s.operatorName}` : ""}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p>{new Date(s.timestamp).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</p>
                    <p className="text-xs text-text-muted">
                      {new Date(s.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>      <DrillDownNav links={[
  { href: "/student", label: "Home" },
  { href: "/student/dashboard", label: "Dashboard" },
  { href: "/student/gate-pass", label: "Gate Pass" },
  { href: "/student/passes", label: "Passes" },
  { href: "/student/attendance", label: "Attendance" },
]} />

    </div>
  );
}

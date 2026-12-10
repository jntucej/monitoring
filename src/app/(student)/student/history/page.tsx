"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowLeft, Loader2, Filter } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import type { Scan } from "@/lib/types";
import { useApi } from "@/hooks/useApi";
import { useAuthStore } from "@/stores/authStore";
import { ActiveFilterBar } from "@/components/shared/ActiveFilterBar";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DonutStat, BarList } from "@/components/shared/infographics";

export default function StudentHistoryPage() {
const api = useApi();

  const [scans, setScans] = useState<Scan[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"ALL" | "IN" | "OUT">("ALL");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const auth = useAuthStore.getState();
        const roll = auth?.user?.uniqueId;
        if (!roll) {
          if (!cancelled) setLoading(false);
          return;
        }
        const res = await fetch(`/api/persons/${encodeURIComponent(roll)}/history?limit=200`, {
          headers: api.getHeaders(),
          cache: "no-store",
        });
        const json = await res.json();
        if (!cancelled) {
          setScans(Array.isArray(json?.data?.history) ? json.data.history : []);
          setLoading(false);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = filter === "ALL" ? scans : scans.filter((s) => s.direction === filter);

  const inCount = scans.filter((s) => s.direction === "IN").length;
  const outCount = scans.length - inCount;
  const gateCounts = new Map<string, number>();
  for (const s of scans) {
    const gate = s.gateName || "Unknown gate";
    gateCounts.set(gate, (gateCounts.get(gate) ?? 0) + 1);
  }
  const gateBars = Array.from(gateCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, value]) => ({ label, value, tone: "info" as const }));

  // Daily IN/OUT trend (last 7 days that have data). Drives the gate-monitoring
  // infographic; real scan timestamps only — no fabricated series.
  const dailyTrend = useMemo(() => {
    const byDay = new Map<string, { in: number; out: number }>();
    for (const s of scans) {
      const day = new Date(s.timestamp).toLocaleDateString("en-CA");
      const rec = byDay.get(day) ?? { in: 0, out: 0 };
      if (s.direction === "IN") rec.in += 1;
      else rec.out += 1;
      byDay.set(day, rec);
    }
    return Array.from(byDay.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .slice(-7)
      .map(([day, v]) => ({
        day: new Date(day).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        in: v.in,
        out: v.out,
      }));
  }, [scans]);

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
          <BarList
            label="Activity by gate"
            href="/student/history"
            items={gateBars}
            emptyLabel="No gate scans recorded yet."
          />
          {!loading && dailyTrend.length > 0 && (
            <div className="rounded-xl border border-border bg-bg-base p-3">
              <p className="text-xs font-medium text-text-muted mb-2">
                Gate movement — last {dailyTrend.length} days
              </p>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailyTrend}
                    margin={{ top: 4, right: 8, left: -16, bottom: 4 }}
                    barCategoryGap="24%"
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
                    <Bar dataKey="in" stackId="a" fill="var(--action-success, #10b981)" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="out" stackId="a" fill="var(--action-danger, #ef4444)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="bg-bg-surface rounded-xl border border-border overflow-hidden">
        <ActiveFilterBar
        chips={
          filter === "ALL"
            ? []
            : [
                {
                  key: "direction",
                  label: "Direction",
                  value: filter,
                  onRemove: () => setFilter("ALL"),
                },
              ]
        }
        shownCount={filtered.length}
        totalCount={scans.length}
        onClearAll={() => setFilter("ALL")}
        noun="scans"
      />

      {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-text-muted text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading history…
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
                      {s.gateName} {s.operatorName ? `• Operator: ${s.operatorName}` : ""}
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

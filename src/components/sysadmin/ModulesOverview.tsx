"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bell, Timer, ShieldCheck, UserCheck, Database, Cpu, Activity,
  CheckCircle2, XCircle, RefreshCw,
} from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { errMsg } from "@/lib/err-msg";
import { getAuthHeaders } from "@/lib/utils";

type Kpi = { label: string; value: string | number; tone?: "ok" | "warn" | "bad" };

async function getJson(path: string) {
  const r = await fetch(path, { headers: getAuthHeaders(), credentials: "include", cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return j?.data ?? j;
}

type ModuleRow = { key: string; ok: boolean; endpoint?: string; data?: Record<string, unknown>; error?: string; status?: number };

/**
 * ModulesOverview — redesigned into proper data panels (not link cards).
 * Each panel pulls LIVE data from its endpoint and renders KPIs + a compact
 * table/list. This is the "one dashboard" catch-all: alerts, jobs, autonomous,
 * security, sessions, database, redis, app-health, backup, notifications,
 * feature-flags, campus. Every legacy module's feature is managed here.
 */
export function ModulesOverview() {
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [summary, setSummary] = useState<{ healthy: number; failing: number; total: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const PANELS: Array<{ key: string; title: string; icon: any; endpoint: string }> = [
    { key: "alerts", title: "Alerts", icon: Bell, endpoint: "/api/admin/alerts/overview" },
    { key: "jobs", title: "Scheduled Jobs", icon: Timer, endpoint: "/api/admin/jobs/overview" },
    { key: "autonomous", title: "Autonomous Monitoring", icon: Cpu, endpoint: "/api/sysadmin/autonomous-monitoring" },
    { key: "security", title: "Security Posture", icon: ShieldCheck, endpoint: "/api/sysadmin/security-posture" },
    { key: "sessions", title: "User Sessions", icon: UserCheck, endpoint: "/api/admin/sessions" },
    { key: "database", title: "Database Health", icon: Database, endpoint: "/api/sysadmin/database-health" },
    { key: "backup", title: "Backup", icon: Activity, endpoint: "/api/sysadmin/backup-status" },
    { key: "notifications", title: "Notifications", icon: Bell, endpoint: "/api/admin/platform/notifications/overview" },
    { key: "feature-flags", title: "Feature Flags", icon: Activity, endpoint: "/api/admin/platform/feature-flags/overview" },
    { key: "departments", title: "Departments", icon: Activity, endpoint: "/api/departments" },
    { key: "classes", title: "Classes", icon: Activity, endpoint: "/api/classes" },
    { key: "students", title: "Students", icon: UserCheck, endpoint: "/api/students" },
    { key: "parents", title: "Parents", icon: UserCheck, endpoint: "/api/parents" },
  ];

  const reload = useMemo(
    () => async () => {
      setLoading(true);
      setErr(null);
      // Each module fetches its OWN endpoint client-side (with the user's
      // cookie) so auth is carried. A failing module degrades independently.
      const rows: ModuleRow[] = await Promise.all(
        PANELS.map(async (p) => {
          try {
            const data = await getJson(p.endpoint);
            return { key: p.key, ok: true, endpoint: p.endpoint, data: data as Record<string, unknown> };
          } catch (e) {
            return { key: p.key, ok: false, endpoint: p.endpoint, error: errMsg(e) };
          }
        })
      );
      setModules(rows);
      setSummary({
        total: rows.length,
        healthy: rows.filter((r) => r.ok).length,
        failing: rows.filter((r) => !r.ok).length,
      });
      setLoading(false);
    },
    []
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  const panel = (p: (typeof PANELS)[number]) => {
    const row = modules.find((m) => m.key === p.key);
    const d = row?.data as Record<string, unknown> | undefined;
    const modErr = row && !row.ok ? row.error ?? `HTTP ${row.status}` : null;
    const Icon = p.icon;
    // Derive KPIs per known shape; generic fallback otherwise.
    let kpis: Kpi[] = [];
    let rows: Array<{ id: string; main: string; sub?: string; tone?: "ok" | "warn" | "bad" }> = [];

    if (p.key === "alerts" && d) {
      kpis = [
        { label: "Open", value: Number(d.open ?? 0), tone: Number(d.open) > 0 ? "warn" : "ok" },
        { label: "MTTA (h)", value: Number(d.mttah ?? 0) },
        { label: "MTTR (h)", value: Number(d.mttrh ?? 0) },
      ];
      const feed = (d.feed as Array<Record<string, unknown>>) ?? [];
      rows = feed.slice(0, 8).map((a) => ({
        id: String(a.id ?? a.alert_id ?? Math.random()),
        main: String(a.title ?? a.name ?? "alert"),
        sub: String(a.severity ?? a.level ?? ""),
        tone: a.severity === "critical" || a.level === "critical" ? "bad" : undefined,
      }));
    } else if (p.key === "jobs" && d) {
      kpis = [
        { label: "Healthy", value: `${d.healthy_pct ?? 0}%`, tone: Number(d.healthy_pct) >= 95 ? "ok" : "warn" },
        { label: "Failed (24h)", value: Number(d.failed_24h ?? 0), tone: Number(d.failed_24h) > 0 ? "bad" : "ok" },
        { label: "In DLQ", value: Number(d.dlq ?? 0), tone: Number(d.dlq) > 0 ? "warn" : "ok" },
      ];
      const matrix = d.runs_matrix as { rows?: string[]; cols?: string[]; data?: Array<Array<number>> } | undefined;
      rows = ((matrix?.rows as string[]) ?? []).slice(0, 8).map((j, i) => ({
        id: j,
        main: j,
        sub: matrix?.data?.[i]?.some((c) => c > 0) ? "active 14d" : "idle",
        tone: undefined,
      }));
    } else if (p.key === "sessions" && d) {
      const list = Array.isArray(d) ? (d as unknown as Array<Record<string, unknown>>) : ((d.sessions as Array<Record<string, unknown>>) ?? []);
      kpis = [{ label: "Active sessions", value: list.length, tone: "ok" }];
      rows = list.slice(0, 8).map((s) => ({
        id: String(s.id ?? Math.random()),
        main: String(s.user_name ?? s.email ?? s.user ?? s.email_address ?? "session"),
        sub: s.ip ? String(s.ip) : s.created_at ? String(s.created_at) : undefined,
      }));
    } else if (p.key === "security" && d) {
      kpis = [
        { label: "Score", value: `${d.score ?? 0}`, tone: Number(d.score) >= 80 ? "ok" : "warn" },
        { label: "Overall", value: String(d.overall ?? "-") },
      ];
      const checks = (d.checks as Array<Record<string, unknown>>) ?? [];
      rows = checks.slice(0, 8).map((c) => ({
        id: String(c.id ?? c.name ?? Math.random()),
        main: String(c.name ?? c.label ?? "check"),
        sub: c.status ? String(c.status) : c.passed ? "pass" : "fail",
        tone: c.passed === false || c.status === "fail" ? "bad" : undefined,
      }));
    } else if (p.key === "autonomous" && d) {
      const keys = Object.keys(d).filter((k) => k !== "generatedAt");
      kpis = [{ label: "Subsystems", value: keys.length, tone: "ok" }];
      rows = keys.slice(0, 8).map((k) => ({
        id: k,
        main: k,
        sub: typeof (d as Record<string, unknown>)[k] === "object" ? "active" : String((d as Record<string, unknown>)[k]),
      }));
    } else if (p.key === "database" && d) {
      kpis = [
        { label: "Status", value: String(d.status ?? d.health ?? "-"), tone: String(d.status ?? d.health) === "healthy" ? "ok" : "warn" },
        { label: "Latency", value: d.latency_ms != null ? `${d.latency_ms}ms` : "-" },
      ];
    } else if ((p.key === "notifications" || p.key === "feature-flags") && d) {
      const counts = d.counts as Record<string, unknown> | undefined;
      const items = (d.items as Array<Record<string, unknown>>) ?? [];
      kpis = counts
        ? Object.entries(counts).slice(0, 4).map(([k, v]) => ({ label: k, value: String(v), tone: "ok" as const }))
        : [{ label: "Total", value: items.length, tone: "ok" as const }];
      rows = items.slice(0, 8).map((it) => ({
        id: String(it.id ?? Math.random()),
        main: String(it.name ?? it.title ?? it.key ?? it.label ?? "item"),
        sub: it.status ? String(it.status) : undefined,
      }));
    } else if (Array.isArray(d)) {
      // Bare-array endpoints: departments, classes, students, parents
      const arr = d as unknown as Array<Record<string, unknown>>;
      kpis = [{ label: "Total", value: arr.length, tone: "ok" }];
      rows = arr.slice(0, 8).map((it) => ({
        id: String(it.id ?? it.code ?? Math.random()),
        main: String(it.name ?? it.title ?? it.label ?? it.code ?? JSON.stringify(it).slice(0, 40)),
        sub: it.status ? String(it.status) : it.code ? String(it.code) : undefined,
      }));
    } else if (d && Array.isArray(d.items)) {
      const items = d.items as Array<Record<string, unknown>>;
      kpis = [{ label: "Total", value: (d.total as number | string) ?? items.length, tone: "ok" }];
      rows = items.slice(0, 8).map((it) => ({
        id: String(it.id ?? Math.random()),
        main: String(it.name ?? it.title ?? it.label ?? JSON.stringify(it).slice(0, 40)),
        sub: it.status ? String(it.status) : undefined,
      }));
    }

    return (
      <div key={p.key} className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon className="w-4 h-4" style={{ color: "var(--accent)" }} />
            <h3 className="text-xs font-bold uppercase tracking-wide">{p.title}</h3>
          </div>
          <button onClick={() => void reload()} title="Reload"
            className="p-1 rounded-md text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {modErr ? (
          <div className="flex items-center gap-1.5 text-[11px] text-rose-500">
            <XCircle className="w-3.5 h-3.5" /> {modErr}
          </div>
        ) : loading && !d ? (
          <div className="h-8 animate-pulse rounded bg-zinc-100 dark:bg-white/5" />
        ) : (
          <>
            {kpis.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {kpis.map((k) => (
                  <div key={k.label}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] ${k.tone === "bad" ? "border-rose-500/30 bg-rose-500/10 text-rose-600" : k.tone === "warn" ? "border-amber-500/30 bg-amber-500/10 text-amber-600" : k.tone === "ok" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600" : "border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300"}`}>
                    <span className="text-[9px] uppercase tracking-wide opacity-70">{k.label}</span>
                    <div className="text-sm font-bold tabular-nums">
                      {k.value === null || k.value === undefined || (typeof k.value === "number" && Number.isNaN(k.value)) ? "—" : String(k.value)}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {rows.length > 0 && (
              <div className="space-y-1">
                {rows.map((r) => (
                  <div key={r.id} className="flex items-center gap-2 px-2 py-1.5 rounded-md border border-zinc-100 dark:border-white/5 text-[11px]">
                    {r.tone === "bad" ? <XCircle className="w-3 h-3 text-rose-500" /> : <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                    <span className="font-medium truncate flex-1">{r.main}</span>
                    {r.sub && <span className="text-zinc-400 truncate">{r.sub}</span>}
                  </div>
                ))}
              </div>
            )}
            {kpis.length === 0 && rows.length === 0 && (
              <div className="text-[11px] text-zinc-400">No data · {row?.endpoint ?? p.key}</div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <WidgetBoundary name="modules-overview">
      {err ? (
        <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-600">
          <XCircle className="w-4 h-4" /> Aggregation fetch failed: {err}
          <button onClick={() => void reload()} className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md border border-rose-500/30 text-[11px]">
            <RefreshCw className="w-3 h-3" /> Retry
          </button>
        </div>
      ) : (
        <>
          {summary && (
            <div className="flex items-center gap-2 mb-3 text-[11px] text-zinc-500">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> {summary.healthy} healthy
              {summary.failing > 0 && (
                <span className="inline-flex items-center gap-1 text-rose-500"><XCircle className="w-3.5 h-3.5" /> {summary.failing} failing</span>
              )}
              <span className="ml-auto">source: <code>/api/sysadmin/modules</code></span>
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {PANELS.map(panel)}
          </div>
        </>
      )}
    </WidgetBoundary>
  );
}

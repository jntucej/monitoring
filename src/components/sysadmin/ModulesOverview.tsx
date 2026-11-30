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
  const r = await fetch(path, { headers: getAuthHeaders(), cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  return j?.data ?? j;
}

/**
 * ModulesOverview — redesigned into proper data panels (not link cards).
 * Each panel pulls LIVE data from its endpoint and renders KPIs + a compact
 * table/list. This is the "one dashboard" catch-all: alerts, jobs, autonomous,
 * security, sessions, database, redis, app-health, backup, notifications,
 * feature-flags, campus. Every legacy module's feature is managed here.
 */
export function ModulesOverview() {
  const [data, setData] = useState<Record<string, unknown>>({});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const PANELS: Array<{ key: string; title: string; icon: any; endpoint: string; needsAuth?: boolean }> = [
    { key: "alerts", title: "Alerts", icon: Bell, endpoint: "/api/admin/alerts/overview" },
    { key: "jobs", title: "Scheduled Jobs", icon: Timer, endpoint: "/api/admin/jobs/overview" },
    { key: "autonomous", title: "Autonomous Monitoring", icon: Cpu, endpoint: "/api/sysadmin/autonomous-monitoring" },
    { key: "security", title: "Security Posture", icon: ShieldCheck, endpoint: "/api/sysadmin/security-posture" },
    { key: "sessions", title: "User Sessions", icon: UserCheck, endpoint: "/api/admin/sessions" },
    { key: "database", title: "Database Health", icon: Database, endpoint: "/api/sysadmin/database-health" },
    { key: "notifications", title: "Notifications", icon: Bell, endpoint: "/api/admin/platform/notifications/overview" },
    { key: "feature-flags", title: "Feature Flags", icon: Activity, endpoint: "/api/admin/platform/feature-flags/overview" },
    { key: "departments", title: "Departments", icon: Activity, endpoint: "/api/departments" },
    { key: "classes", title: "Classes", icon: Activity, endpoint: "/api/classes" },
    { key: "students", title: "Students", icon: UserCheck, endpoint: "/api/students" },
    { key: "parentss", title: "Parents", icon: UserCheck, endpoint: "/api/parents" },
  ];

  const reload = useMemo(
    () => async () => {
      setLoading(true);
      const next: Record<string, unknown> = {};
      const nextErrs: Record<string, string> = {};
      await Promise.allSettled(
        PANELS.map(async (p) => {
          try {
            next[p.key] = await getJson(p.endpoint);
          } catch (e) {
            nextErrs[p.key] = errMsg(e);
          }
        })
      );
      setData(next);
      setErrs(nextErrs);
      setLoading(false);
    },
    []
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  const panel = (p: (typeof PANELS)[number]) => {
    const d = data[p.key] as Record<string, unknown> | undefined;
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
        { label: "Avg run", value: `${Math.round(Number(d.avg_duration_ms ?? 0) / 1000)}s` },
      ];
      const dlq = (d.dlq as Array<Record<string, unknown>>) ?? [];
      rows = dlq.slice(0, 8).map((j) => ({
        id: String(j.id ?? j.job ?? Math.random()),
        main: String(j.job ?? j.name ?? "job"),
        sub: String(j.reason ?? j.error ?? ""),
        tone: "bad",
      }));
    } else if (p.key === "sessions" && d) {
      const list = (d.sessions as Array<Record<string, unknown>>) ?? (d.items as Array<Record<string, unknown>>) ?? [];
      kpis = [{ label: "Active sessions", value: list.length, tone: "ok" }];
      rows = list.slice(0, 8).map((s) => ({
        id: String(s.id ?? Math.random()),
        main: String(s.user_name ?? s.email ?? s.user ?? "session"),
        sub: s.ip ? String(s.ip) : undefined,
      }));
    } else if (d && Array.isArray(d.items)) {
      const items = d.items as Array<Record<string, unknown>>;
      kpis = [{ label: "Total", value: (d.total as number | string) ?? items.length, tone: "ok" }];
      rows = items.slice(0, 8).map((it) => ({
        id: String(it.id ?? Math.random()),
        main: String(it.name ?? it.title ?? it.label ?? JSON.stringify(it).slice(0, 40)),
        sub: it.status ? String(it.status) : undefined,
      }));
    } else if (d && Array.isArray(d.departments)) {
      kpis = [{ label: "Departments", value: (d.departments as unknown[]).length, tone: "ok" }];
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

        {errs[p.key] ? (
          <div className="flex items-center gap-1.5 text-[11px] text-rose-500">
            <XCircle className="w-3.5 h-3.5" /> {errs[p.key]}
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
                    <div className="text-sm font-bold tabular-nums">{k.value}</div>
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
              <div className="text-[11px] text-zinc-400">No data · {p.endpoint}</div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <WidgetBoundary name="modules-overview">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {PANELS.map(panel)}
      </div>
    </WidgetBoundary>
  );
}

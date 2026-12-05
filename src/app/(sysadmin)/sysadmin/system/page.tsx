"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";


import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Clock, Database, Sparkles, Layout, ArrowUpRight, Server } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function SystemHubPage() {
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [redis, setRedis] = useState<Record<string, unknown> | null>(null);
  const [jobs, setJobs] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/sysadmin/database-health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then((j) => alive && setHealth(j?.data ?? null)).catch(() => {});
    fetch("/api/sysadmin/redis", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then((j) => alive && setRedis(j?.data ?? null)).catch(() => {});
    fetch("/api/sysadmin/worker-jobs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then((j) => alive && setJobs(j?.data ?? null)).catch(() => {});
    return () => { alive = false; };
  }, []);

  const dbStatus = health?.status ?? "unknown";
  const redisUp = !!redis?.reachable;
  const jobsTotal = (jobs?.jobs as unknown[])?.length ?? 0;
  const jobsStale = (jobs?.stale_count as number) ?? 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <ContextSituationBar
        roleLabel="System Admin"
        purpose="Manage and monitor system for campus operations."
        why="Record the version number here before any deployment so you can reference it in incident reports."
        contextLabel="System"
        statusSummary={`Postgres ${String(dbStatus)} · Redis ${redisUp ? "up" : "down"} · ${jobsTotal} cron jobs (${jobsStale} stale)`}
        primaryAction={{ label: "SysAdmin Overview", href: "/sysadmin" }}
        secondaryAction={{ label: "System Health", href: "/sysadmin/health" }}
      />
      <div>
        <p className="text-2xl font-bold tracking-tight text-text-primary">System Operations & Integrations</p>
        <p className="text-sm text-text-secondary mt-1">
          Monitor service uptime, background job schedulers, webhooks, and UI navigation hierarchies.
        </p>
      </div>

      {/* Live KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">PostgreSQL</div>
          <div className={`mt-1 text-sm font-bold uppercase ${dbStatus === "healthy" ? "text-emerald-600" : "text-rose-600"}`}>
            {String(dbStatus)}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">Redis</div>
          <div className={`mt-1 text-sm font-bold uppercase ${redisUp ? "text-emerald-600" : "text-rose-600"}`}>
            {redisUp ? "UP" : "DOWN"}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">Cron Jobs</div>
          <div className="mt-1 text-sm font-bold tabular-nums text-text-primary">{jobsTotal}</div>
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <div className="text-xs text-text-tertiary">Stale Jobs</div>
          <div className={`mt-1 text-sm font-bold tabular-nums ${jobsStale > 0 ? "text-amber-600" : "text-emerald-600"}`}>
            {jobsStale}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Link
          href="/sysadmin/health"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-40"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-emerald-500/10 text-action-success">
              <Activity className="w-5 h-5" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-text-primary">System Health & Telemetry</h3>
            <p className="text-xs text-text-secondary mt-0.5">Postgres pool, Auth, Redis cache latencies</p>
          </div>
        </Link>

        <Link
          href="/sysadmin/jobs"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-40"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-blue-500/10 text-action-primary">
              <Clock className="w-5 h-5" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-text-primary">Scheduled Cron Jobs</h3>
            <p className="text-xs text-text-secondary mt-0.5">Nightly curfews, auto-archiving, cleanup</p>
          </div>
        </Link>

        <Link
          href="/sysadmin/integrations"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-40"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-purple-500/10 text-unit-c">
              <Database className="w-5 h-5" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-text-primary">Integration Hub</h3>
            <p className="text-xs text-text-secondary mt-0.5">ERP connectors, biometric sync, webhooks</p>
          </div>
        </Link>

        <Link
          href="/sysadmin/scheduling"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-40"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-amber-500/10 text-action-warning">
              <Sparkles className="w-5 h-5" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-text-primary">Smart Shift Scheduling</h3>
            <p className="text-xs text-text-secondary mt-0.5">AI operator rostering & coverage rules</p>
          </div>
        </Link>

        <Link
          href="/sysadmin/navigation"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-40"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-sky-500/10 text-sky-500">
              <Layout className="w-5 h-5" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-text-primary">Navigation Menu Editor</h3>
            <p className="text-xs text-text-secondary mt-0.5">Customize role menus & sidebar hierarchies</p>
          </div>
        </Link>

        <Link
          href="/sysadmin/infrastructure"
          className="surface-card p-5 bg-bg-base hover: (--primary)] transition group flex flex-col justify-between h-40"
        >
          <div className="flex items-start justify-between">
            <div className="surface-card p-3 bg-rose-500/10 text-action-danger">
              <Server className="w-5 h-5" />
            </div>
            <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-[var(--primary)] transition" />
          </div>
          <div>
            <h3 className="font-semibold text-sm text-text-primary">Infrastructure Monitoring</h3>
            <p className="text-xs text-text-secondary mt-0.5">Docker fleet, CPU/memory, container telemetry</p>
          </div>
        </Link>
      </div>      <DrillDownNav links={ [
  { href: "/sysadmin", label: "Home" },
  { href: "/sysadmin/center", label: "Center" },
  { href: "/sysadmin/infrastructure", label: "Infrastructure" },
  { href: "/sysadmin/security", label: "Security" },
  { href: "/sysadmin/gates", label: "Gates" },
  { href: "/sysadmin/settings", label: "Settings" },
] } />

    </div>
  );
}

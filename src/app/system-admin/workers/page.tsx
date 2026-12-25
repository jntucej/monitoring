// src/app/system-admin/workers/page.tsx
// Worker/scheduler monitoring page. Consumes /api/system-admin/workers.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Clock, AlertCircle, CheckCircle, RefreshCw, RotateCw, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface WorkerJob {
  id: string;
  name: string;
  category: string | null;
  priority: string | null;
  enabled: boolean | null;
  lastRun: string | null;
  lastStatus: string | null;
  runsTotal: number | null;
  runsFailed: number | null;
  successRate: number | null;
  avgDurationMs: number | null;
}

interface WorkersData {
  available: boolean;
  source: string;
  error?: string;
  summary: { total: number; running: number; failed: number; queued: number; succeeded: number };
  jobs: WorkerJob[];
}

function statusBadge(status: string | null) {
  const cfg: Record<string, string> = {
    SUCCESS: "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50",
    FAILED: "bg-sys-critical-bg text-sys-critical-600 border-sys-critical-border/50",
    RUNNING: "bg-sys-primary-bg text-sys-primary-600 border-sys-primary-border/50",
    QUEUED: "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
  };
  const base = "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border";
  return <span className={cn(base, cfg[status ?? ""] || "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>{status ?? "—"}</span>;
}

export default function WorkersPage() {
  const [data, setData] = React.useState<WorkersData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  const [triggering, setTriggering] = React.useState<string | null>(null);
  const [triggerError, setTriggerError] = React.useState<string | undefined>(undefined);
  const [triggerConfirm, setTriggerConfirm] = React.useState<{ id: string; action: string } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/workers", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load worker data"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleTrigger(id: string, action: "trigger" | "retry") {
    setTriggerError(undefined);
    setTriggering(id);
    try {
      const res = await fetch("/api/system-admin/workers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setTriggerConfirm({ id, action });
      setTimeout(() => setTriggerConfirm(null), 3000);
    } catch (err) {
      setTriggerError(err instanceof Error ? err.message : `Failed to ${action} job`);
    } finally {
      setTriggering(null);
    }
  }

  const summary = data?.summary;

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Workers & Scheduler"
        subtitle="Scheduled job status, run history, and success rates from the real scheduled_jobs table."
        breadcrumbs={[{ label: "System Admin" }, { label: "Detect" }, { label: "Workers & Scheduler" }]}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-5">
        <MetricCard
          label="Total jobs"
          value={summary?.total ?? 0}
          status={loading || !data ? "unknown" : "healthy"}
          trend="neutral"
          icon={RefreshCw}
        />
        <MetricCard
          label="Running"
          value={summary?.running ?? 0}
          status={loading || !data ? "unknown" : summary?.running! > 0 ? "degraded" : "healthy"}
          trend="neutral"
          icon={Clock}
        />
        <MetricCard
          label="Succeeded"
          value={summary?.succeeded ?? 0}
          status="healthy"
          trend="neutral"
          icon={CheckCircle}
        />
        <MetricCard
          label="Failed"
          value={summary?.failed ?? 0}
          status={loading || !data ? "unknown" : summary?.failed! > 0 ? "critical" : "healthy"}
          trend="neutral"
          icon={AlertCircle}
        />
        <MetricCard
          label="Queued"
          value={summary?.queued ?? 0}
          status={loading || !data ? "unknown" : summary?.queued! > 0 ? "degraded" : "healthy"}
          trend="neutral"
          icon={Activity}
        />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4" /> Job inventory
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-40 flex items-center justify-center">
              <Skeleton className="h-8 w-32" />
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
              {error}
            </div>
          ) : !data?.available ? (
            <div className="p-4 rounded-lg bg-sys-neutral-bg/10 border border-sys-neutral-border/30 text-sys-neutral-600 text-sm">
              {data?.error || "Worker data unavailable. The scheduled_jobs table may not exist."}
            </div>
          ) : data?.jobs.length === 0 ? (
            <div className="p-4 text-center text-sys-text-muted">
              No scheduled jobs found. Insert rows into public.scheduled_jobs to populate this view.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left">Name</TableHead>
                  <TableHead className="text-left w-32">Category</TableHead>
                  <TableHead className="text-left w-20">Priority</TableHead>
                  <TableHead className="text-center w-16">Enabled</TableHead>
                  <TableHead className="text-center w-20">Last status</TableHead>
                  <TableHead className="text-left w-32">Last run</TableHead>
                  <TableHead className="text-right w-20">Runs</TableHead>
                  <TableHead className="text-right w-20">Success rate</TableHead>
                  <TableHead className="text-right w-24">Avg duration</TableHead>
                  <TableHead className="text-center w-32">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.jobs.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="font-mono text-sm">{j.name}</TableCell>
                    <TableCell className="text-sm text-sys-text-secondary">{j.category ?? "—"}</TableCell>
                    <TableCell className="text-sm text-sys-text-secondary">{j.priority ?? "—"}</TableCell>
                    <TableCell className="text-center">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", j.enabled ? "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50" : "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>
                        {j.enabled ? "Yes" : "No"}
                      </span>
                    </TableCell>
                    <TableCell className="text-center">{statusBadge(j.lastStatus)}</TableCell>
                    <TableCell className="font-mono text-xs">{j.lastRun ?? "—"}</TableCell>
                    <TableCell className="text-right text-sm font-mono">{j.runsTotal ?? "—"}</TableCell>
                    <TableCell className="text-right text-sm font-mono">{j.successRate === null ? "—" : j.successRate.toFixed(1) + "%"}</TableCell>
                    <TableCell className="text-right text-sm font-mono">{j.avgDurationMs === null ? "—" : j.avgDurationMs.toFixed(0) + " ms"}</TableCell>
                    <TableCell className="text-center">
                      {(triggering === j.id ? (
                        <RotateCw className="h-4 w-4 animate-spin text-sys-text-muted" />
                      ) : (
                        <>
                          {triggerConfirm?.id === j.id ? (
                            <button
                              onClick={() => handleTrigger(j.id, triggerConfirm.action === "trigger" ? "retry" : "trigger")}
                              className="px-2 py-1 rounded text-xs font-medium border bg-sys-critical-bg text-sys-critical-600 hover:bg-sys-critical-600 hover:text-white transition-colors"
                              title={`Confirm ${triggerConfirm.action} ${j.name}`}
                              aria-label={`Confirm ${triggerConfirm.action} ${j.name}`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                            </button>
                          ) : (
                            <>
                              {j.lastStatus === "FAILED" ? (
                                <button
                                  onClick={() => handleTrigger(j.id, "retry")}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors
                                    bg-sys-surface-muted hover:bg-sys-primary/10 text-sys-primary-600 hover:text-sys-primary disabled:opacity-50 disabled:cursor-not-allowed"
                                  title={`Retry ${j.name}`}
                                  aria-label={`Retry ${j.name}`}
                                >
                                  <RotateCw className="h-3 w-3" />
                                  Retry
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleTrigger(j.id, "trigger")}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors
                                    bg-sys-surface-muted hover:bg-sys-primary/10 text-sys-primary-600 hover:text-sys-primary disabled:opacity-50 disabled:cursor-not-allowed"
                                  title={`Trigger ${j.name}`}
                                  aria-label={`Trigger ${j.name}`}
                                >
                                  <RotateCw className="h-3 w-3" />
                                  Trigger
                                </button>
                              )}
                            </>
                          )}
                        </>
                      ))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

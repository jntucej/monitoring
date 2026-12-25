// src/app/system-admin/containers/page.tsx
// Container monitoring page. Consumes /api/system-admin/containers.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Database, Server, AlertCircle, CheckCircle, RotateCw, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface ContainerRow {
  name: string;
  state: string;
  cpu: number | null;
  memory: number | null;
  restarts: number;
  source: string;
  error?: string;
}

interface ContainersData {
  total: number;
  running: number;
  failed: number;
  source: string;
  error?: string;
  containers: ContainerRow[];
}

function stateBadge(state: string) {
  const cfg: Record<string, string> = {
    running: "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50",
    exited: "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
    dead: "bg-sys-critical-bg text-sys-critical-600 border-sys-critical-border/50",
    paused: "bg-sys-warning-bg text-sys-warning-600 border-sys-warning-border/50",
    restarting: "bg-sys-warning-bg text-sys-warning-600 border-sys-warning-border/50",
    created: "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
  };
  const base = "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border";
  return <span className={cn(base, cfg[state] || "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>{state}</span>;
}

export default function ContainersPage() {
  const [data, setData] = React.useState<ContainersData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  const [restarting, setRestarting] = React.useState<string | null>(null);
  const [restartError, setRestartError] = React.useState<string | undefined>(undefined);
  const [restartConfirm, setRestartConfirm] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/containers", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load containers"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleRestart(name: string) {
    setRestartError(undefined);
    setRestarting(name);
    try {
      const res = await fetch("/api/system-admin/containers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setRestartConfirm(name);
      setTimeout(() => setRestartConfirm(null), 3000);
    } catch (err) {
      setRestartError(err instanceof Error ? err.message : "Failed to restart container");
    } finally {
      setRestarting(null);
    }
  }

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Containers"
        subtitle="Real-time container state, CPU, memory, and restarts discovered from Prometheus."
        breadcrumbs={[{ label: "System Admin" }, { label: "Detect" }, { label: "Containers" }]}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-4">
        <MetricCard
          label="Total Containers"
          value={data?.total ?? 0}
          status={loading || !data ? "unknown" : data.failed > 0 ? "critical" : "healthy"}
          trend="neutral"
          icon={Server}
        />
        <MetricCard
          label="Running"
          value={data?.running ?? 0}
          status="healthy"
          trend="neutral"
          icon={CheckCircle}
        />
        <MetricCard
          label="Failed / Stopped"
          value={data?.failed ?? 0}
          status={loading || !data ? "unknown" : data.failed > 0 ? "critical" : "healthy"}
          trend="neutral"
          icon={AlertCircle}
        />
        <MetricCard
          label="Source"
          value={data?.source ?? "—"}
          status={loading || !data ? "unknown" : data.error ? "critical" : "healthy"}
          trend="neutral"
          icon={Database}
        />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4" /> Container inventory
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
          ) : data?.containers.length === 0 ? (
            <div className="p-4 text-center text-sys-text-muted">
              No containers discovered from Prometheus. Check that node_exporter / cAdvisor
              targets are scrapeable and that container metrics exist.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left w-48">Name</TableHead>
                  <TableHead className="text-left w-20">State</TableHead>
                  <TableHead className="text-right w-20">CPU %</TableHead>
                  <TableHead className="text-right w-24">Memory</TableHead>
                  <TableHead className="text-center w-16">Restarts</TableHead>
                  <TableHead className="text-left">Source</TableHead>
                  <TableHead className="text-center w-20">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.containers.map((c) => (
                  <TableRow key={c.name}>
                    <TableCell className="font-mono text-sm">{c.name}</TableCell>
                    <TableCell>{stateBadge(c.state)}</TableCell>
                    <TableCell className="text-right text-sm font-mono">
                      {c.cpu === null ? "—" : c.cpu.toFixed(1)}
                    </TableCell>
                    <TableCell className="text-right text-sm font-mono">
                      {c.memory === null ? "—" : (c.memory / 1024 / 1024).toFixed(1) + " MiB"}
                    </TableCell>
                    <TableCell className="text-center text-sm font-mono">{c.restarts}</TableCell>
                    <TableCell className="text-xs text-sys-text-muted">{c.source}{c.error ? ` · ${c.error}` : ""}</TableCell>
                    <TableCell className="text-center">
                      {restarting === c.name ? (
                        <RotateCw className="h-4 w-4 animate-spin text-sys-text-muted" />
                      ) : (
                        <button
                          onClick={() => setRestartConfirm(c.name)}
                          disabled={c.state !== "running"}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors
                            bg-sys-surface-muted hover:bg-sys-primary/10 text-sys-primary-600 hover:text-sys-primary disabled:opacity-50 disabled:cursor-not-allowed"
                          title={c.state !== "running" ? "Restart only available for running containers" : "Restart container"}
                          aria-label={`Restart ${c.name}`}
                        >
                          <RotateCw className="h-3 w-3" />
                          Restart
                        </button>
                      )}
                      {restartConfirm === c.name && (
                        <button
                          onClick={() => handleRestart(c.name)}
                          className="ml-2 inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border bg-sys-critical-bg text-sys-critical-600 hover:bg-sys-critical-600 hover:text-white transition-colors"
                          title={`Confirm restart ${c.name}`}
                          aria-label={`Confirm restart ${c.name}`}
                        >
                          <AlertTriangle className="h-3 w-3" />
                          Confirm
                        </button>
                      )}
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

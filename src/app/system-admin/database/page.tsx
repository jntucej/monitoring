// src/app/system-admin/database/page.tsx
// Database monitoring page. Consumes /api/system-admin/database.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Database, AlertCircle, CheckCircle, Clock, Terminal, RotateCw, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface DatabaseConnection {
  pid: number;
  state: string;
  query: string | null;
  queryStart: string | null;
  usename: string | null;
}

interface DatabaseData {
  available: boolean;
  source: string;
  error?: string;
  connections: {
    current: number;
    max: number;
    utilization: number;
    byState: Record<string, number>;
    longRunningTransactions: number;
    list: DatabaseConnection[];
  };
  size: string;
}

function utilizationStatus(u: number) {
  if (u > 90) return "critical";
  if (u > 70) return "degraded";
  return "healthy";
}

export default function DatabasePage() {
  const [data, setData] = React.useState<DatabaseData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  const [terminating, setTerminating] = React.useState<number | null>(null);
  const [termError, setTermError] = React.useState<string | undefined>(undefined);
  const [termConfirm, setTermConfirm] = React.useState<number | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/database", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load database metrics"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function handleTerminate(pid: number) {
    setTermError(undefined);
    setTerminating(pid);
    try {
      const res = await fetch(`/api/system-admin/database?pid=${pid}`, {
        method: "POST",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setTermConfirm(pid);
      setTimeout(() => setTermConfirm(null), 3000);
    } catch (err) {
      setTermError(err instanceof Error ? err.message : "Failed to terminate connection");
    } finally {
      setTerminating(null);
    }
  }

  const conn = data?.connections;
  const util = conn?.utilization ?? 0;

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="PostgreSQL"
        subtitle="Real connection counts, utilization by state, long-running transactions, and database size."
        breadcrumbs={[{ label: "System Admin" }, { label: "Detect" }, { label: "Database" }]}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Status"
          value={data?.available ? "Available" : "Unavailable"}
          status={loading || !data ? "unknown" : data.available ? "healthy" : "critical"}
          trend="neutral"
          icon={Database}
        />
        <MetricCard
          label="Connections"
          value={conn?.current ?? 0}
          delta={conn?.max ? `${conn?.current}/${conn.max}` : "—"}
          status={loading || !data ? "unknown" : utilizationStatus(util)}
          trend="neutral"
          icon={Activity}
        />
        <MetricCard
          label="Pool utilization"
          value={Number.isFinite(util) ? util.toFixed(1) + "%" : "—"}
          status={loading || !data ? "unknown" : utilizationStatus(util)}
          trend="neutral"
          icon={CheckCircle}
        />
        <MetricCard
          label="Long-running txns"
          value={conn?.longRunningTransactions ?? 0}
          status={loading || !data ? "unknown" : conn?.longRunningTransactions && conn.longRunningTransactions > 0 ? "degraded" : "healthy"}
          trend="neutral"
          icon={Clock}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border sysadmin-border bg-sys-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4" /> Connections by state
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              <div className="h-32 flex items-center justify-center">
                <Skeleton className="h-8 w-32" />
              </div>
            ) : error ? (
              <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
                {error}
              </div>
            ) : Object.entries(conn?.byState ?? {}).length === 0 ? (
              <div className="p-4 text-center text-sys-text-muted">No connection state data</div>
            ) : (
              <>
                {Object.entries(conn?.byState ?? {}).map(([state, n]) => (
                  <div key={state} className="flex items-center justify-between py-1 border-b border-sys-border/50 last:border-0">
                    <span className="text-sm text-sys-text-secondary">{state}</span>
                    <span className="text-sm font-mono text-sys-text-primary">{n}</span>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card className="border sysadmin-border bg-sys-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4" /> Database size
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              <div className="h-32 flex items-center justify-center">
                <Skeleton className="h-8 w-32" />
              </div>
            ) : error ? (
              <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
                {error}
              </div>
            ) : (
              <div className="flex items-center justify-between py-2 border-b border-sys-border/50 last:border-0">
                <span className="text-sm text-sys-text-secondary">Size</span>
                <span className="text-sm font-mono text-sys-text-primary">{data?.size ?? "—"}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Terminal className="h-4 w-4" /> Source & diagnostics
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between py-1 border-b border-sys-border/50 last:border-0">
            <span className="text-sm text-sys-text-secondary">Source</span>
            <span className="text-sm font-mono text-sys-text-primary">{data?.source ?? "—"}</span>
          </div>
          {data?.error && (
            <div className="p-3 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
              {data.error}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active connections */}
      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4" /> Active connections
          </CardTitle>
          {conn?.list && conn.list.length > 0 && (
            <span className="text-xs text-sys-text-muted">{conn.list.length} active</span>
          )}
        </CardHeader>
        <CardContent className="p-3">
          {loading ? (
            <div className="h-32 flex items-center justify-center">
              <Skeleton className="h-8 w-32" />
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
              {error}
            </div>
          ) : conn?.list?.length === 0 ? (
            <div className="p-4 text-center text-sys-text-muted">No active connections</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-left w-20">PID</TableHead>
                    <TableHead className="text-left">User</TableHead>
                    <TableHead className="text-left w-24">State</TableHead>
                    <TableHead className="text-left">Query</TableHead>
                    <TableHead className="text-left w-20">Query Start</TableHead>
                    <TableHead className="text-center w-16">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(conn ? conn.list : []).map((c) => (
                    <TableRow key={c.pid}>
                      <TableCell className="font-mono text-sm">{c.pid}</TableCell>
                      <TableCell className="text-sm font-mono">{c.usename ?? "—"}</TableCell>
                      <TableCell className="text-sm font-mono">{c.state}</TableCell>
                      <TableCell className="text-xs text-sys-text-muted truncate max-w-xs">
                        {c.query ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-sys-text-muted">
                        {c.queryStart ? new Date(c.queryStart).toLocaleTimeString() : "—"}
                      </TableCell>
                      <TableCell className="text-center">
                        {terminating === c.pid ? (
                          <RotateCw className="h-4 w-4 animate-spin text-sys-text-muted" />
                        ) : (
                          <>
                            {termConfirm === c.pid ? (
                              <button
                                onClick={() => handleTerminate(c.pid)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border bg-sys-critical-bg text-sys-critical-600 hover:bg-sys-critical-600 hover:text-white transition-colors"
                                title={`Terminate connection ${c.pid}`}
                                aria-label={`Terminate connection ${c.pid}`}
                              >
                                <AlertTriangle className="h-3 w-3" />
                                Terminate
                              </button>
                            ) : (
                              <button
                                onClick={() => setTermConfirm(c.pid)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium border transition-colors
                                  bg-sys-surface-muted hover:bg-sys-primary/10 text-sys-primary-600 hover:text-sys-primary disabled:opacity-50 disabled:cursor-not-allowed"
                                title={`Terminate connection ${c.pid}`}
                                aria-label={`Terminate connection ${c.pid}`}
                              >
                                <RotateCw className="h-3 w-3" />
                                Terminate
                              </button>
                            )}
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

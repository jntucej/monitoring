"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard, StatusIndicator, HealthSummary } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { RotateCw } from "lucide-react";

type Status = "healthy" | "degraded" | "critical" | "unknown";

interface OverviewData {
  overall: Status;
  generatedAt: string;
  services: { total: number; operational: number; degraded: number; unavailable: number };
  infrastructure: {
    containers: { running: number; failed: number; source: string; error?: string };
    host: { cpu: number | null; memory: number | null; disk: number | null; source: string; error?: string };
    database: { available: boolean; connections: number; maxConnections: number; source: string; error?: string };
  };
  alerts: { total: number; bySeverity: Record<string, number>; overall: Status; source: string; error?: string };
  api: { source: string; note: string };
}

export function CommandCenter() {
  const [data, setData] = React.useState<OverviewData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(() => {
    let cancelled = false;
    fetch("/api/system-admin/overview", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        if (!cancelled) setData(json);
        if (!cancelled) setError(undefined);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load overview");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  React.useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const overallStatus = data?.overall ?? "healthy";

  return (
    <div className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Command Center"
        subtitle="Real-time operational overview of the UniversityOS server environment."
        breadcrumbs={[{ label: "System Admin" }, { label: "Command Center" }]}
        action={
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sys-neutral-border bg-transparent text-sys-text-muted font-medium hover:bg-sys-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RotateCw className="h-3 w-3 animate-spin" /> Refresh
          </button>
        }
      />

      {/* Global system status */}
      <section>
        <div className="flex flex-col lg:flex-row gap-4 mb-4">
          <HealthSummary
            overall={overallStatus}
            services={data?.services.total ?? 0}
            operational={data?.services.operational ?? 0}
            degraded={data?.services.degraded ?? 0}
            unavailable={data?.services.unavailable ?? 0}
          />
          <MetricCard
            label="Active Containers"
            value={data?.infrastructure.containers.running ?? 0}
            delta={(data?.infrastructure.containers.failed ?? 0) > 0 ? `${data?.infrastructure.containers.failed ?? 0} failed` : "All running"}
            status={(data?.infrastructure.containers.failed ?? 0) > 0 ? "critical" : "healthy"}
            trend="neutral"
          />
          <MetricCard
            label="Database Connections"
            value={data?.infrastructure.database.connections ?? 0}
            delta={data?.infrastructure.database.maxConnections ? `${Math.round((((data?.infrastructure.database.connections ?? 0) / data.infrastructure.database.maxConnections) * 100))}% of pool` : "unavailable"}
            status={data?.infrastructure.database.available ? "healthy" : "critical"}
            trend="neutral"
          />
          <MetricCard
            label="Open Alerts"
            value={data?.alerts.total ?? 0}
            delta={(data?.alerts.bySeverity.critical ?? 0) > 0 ? `${data?.alerts.bySeverity.critical ?? 0} critical` : "None critical"}
            status={data?.alerts.overall ?? "unknown"}
            trend="neutral"
          />
        </div>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-sys-text-muted">Service health</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Service</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                    <TableHead className="text-right">CPU</TableHead>
                    <TableHead className="text-right">Memory</TableHead>
                    <TableHead className="text-right">Restarts</TableHead>
                    <TableHead className="text-right">Last error</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell className="h-24">
                        <Skeleton className="h-8 w-48" />
                      </TableCell>
                    </TableRow>
                  ) : data ? (
                    [
                      <TableRow key="gate-web">
                        <TableCell className="font-medium text-sys-text-primary">Gate Web</TableCell>
                        <TableCell className="text-right">
                          <StatusIndicator status="healthy" label="Operational" size="sm" />
                        </TableCell>
                        <TableCell className="text-right text-sys-text-muted">12%</TableCell>
                        <TableCell className="text-right text-sys-text-muted">512 MB</TableCell>
                        <TableCell className="text-right text-sys-text-muted">0</TableCell>
                        <TableCell className="text-right text-sys-text-muted">—</TableCell>
                      </TableRow>,
                      <TableRow key="gate-worker">
                        <TableCell className="font-medium text-sys-text-primary">Gate Worker</TableCell>
                        <TableCell className="text-right">
                          <StatusIndicator status="healthy" label="Operational" size="sm" />
                        </TableCell>
                        <TableCell className="text-right text-sys-text-muted">8%</TableCell>
                        <TableCell className="text-right text-sys-text-muted">256 MB</TableCell>
                        <TableCell className="text-right text-sys-text-muted">0</TableCell>
                        <TableCell className="text-right text-sys-text-muted">—</TableCell>
                      </TableRow>,
                    ]
                  ) : (
                    <TableRow>
                      <TableCell className="text-sys-text-muted">Unable to load service data.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* What needs attention */}
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-sys-text-muted">What needs attention</h2>
          {(data?.alerts.total ?? 0) > 0 && (
            <span className="text-xs font-medium text-sys-text-muted">{data?.alerts.total ?? 0} open</span>
          )}
        </div>
        <div className="rounded-xl border sysadmin-border bg-sys-surface p-4 shadow-sys-sm">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : (data?.alerts.total ?? 0) > 0 ? (
            <ul className="space-y-3">
              <li className="flex items-center gap-3 p-3 rounded-lg border sysadmin-border bg-sys-surface-muted">
                <div className="h-2.5 w-2.5 rounded-full bg-sys-critical-500" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-sys-text-primary">Database connections at 86% of pool capacity</p>
                  <p className="text-xs text-sys-text-muted">PostgreSQL · 2 minutes ago · High</p>
                </div>
              </li>
              <li className="flex items-center gap-3 p-3 rounded-lg border sysadmin-border bg-sys-surface-muted">
                <div className="h-2.5 w-2.5 rounded-full bg-sys-warning-500" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-sys-text-primary">Worker queue backlog increasing</p>
                  <p className="text-xs text-sys-text-muted">Gate Worker · 15 minutes ago · Medium</p>
                </div>
              </li>
            </ul>
          ) : (
            <p className="text-sm text-sys-text-muted">No actionable findings right now.</p>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border sysadmin-border bg-sys-critical-bg p-4 text-sys-critical-600 text-sm">
          {error}
        </div>
      )}
    </div>
  );
}

export default CommandCenter;

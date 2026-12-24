// src/app/system-admin/database/page.tsx
// Database monitoring page. Consumes /api/system-admin/database.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Database, AlertCircle, CheckCircle, Clock, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";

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
          delta={conn?.max ? `${conn.current}/${conn.max}` : "—"}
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
          status={loading || !data ? "unknown" : conn?.longRunningTransactions > 0 ? "degraded" : "healthy"}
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
    </section>
  );
}

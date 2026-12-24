// src/app/system-admin/redis/page.tsx
// Redis monitoring page. Consumes /api/system-admin/database (Redis info is
// surfaced via the existing checkSystemHealth path; here we render the cache
// view from the database API's connection info plus a best-effort Redis
// availability check through the health endpoint).
//
// Note: there is no dedicated Redis API route yet. This page reads Redis
// availability from /api/health/public and reports honestly when unavailable.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Database, AlertCircle, CheckCircle, HardDrive } from "lucide-react";
import { cn } from "@/lib/utils";

interface HealthCheck {
  ok: boolean;
  redis?: {
    status: string;
    latency: number;
    error?: string;
  };
}

export default function RedisPage() {
  const [data, setData] = React.useState<HealthCheck | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/health/public", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load Redis health"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const redis = data?.redis;
  const available = redis?.status === "healthy";

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Redis / Cache"
        subtitle="Redis availability, ping latency, and queue state from the system health check."
        breadcrumbs={[{ label: "System Admin" }, { label: "Detect" }, { label: "Redis / Cache" }]}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Status"
          value={loading ? "—" : available ? "Available" : "Unavailable"}
          status={loading ? "unknown" : available ? "healthy" : "critical"}
          trend="neutral"
          icon={Database}
        />
        <MetricCard
          label="Ping latency"
          value={loading ? "—" : redis?.latency !== undefined ? redis.latency + " ms" : "—"}
          status={loading ? "unknown" : available ? "healthy" : "critical"}
          trend="neutral"
          icon={Activity}
        />
        <MetricCard
          label="Source"
          value="system health"
          status="healthy"
          trend="neutral"
          icon={CheckCircle}
        />
        <MetricCard
          label="Error"
          value={loading || !redis?.error ? "—" : redis.error.slice(0, 40)}
          status={loading ? "unknown" : redis?.error ? "degraded" : "healthy"}
          trend="neutral"
          icon={AlertCircle}
        />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HardDrive className="h-4 w-4" /> Cache & queue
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
            <>
              <div className="flex items-center justify-between py-1 border-b border-sys-border/50 last:border-0">
                <span className="text-sm text-sys-text-secondary">Available</span>
                <span className="text-sm font-mono text-sys-text-primary">{available ? "Yes" : "No"}</span>
              </div>
              {redis?.status && (
                <div className="flex items-center justify-between py-1 border-b border-sys-border/50 last:border-0">
                  <span className="text-sm text-sys-text-secondary">Reported status</span>
                  <span className="text-sm font-mono text-sys-text-primary">{redis.status}</span>
                </div>
              )}
              {!available && (
                <div className="p-3 rounded-lg bg-sys-neutral-bg/10 border border-sys-neutral-border/30 text-sys-neutral-600 text-sm">
                  Redis is not reporting as available through /api/health/public.
                  Queue depth and memory utilization require the Redis client to be
                  reachable from this Next.js instance.
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

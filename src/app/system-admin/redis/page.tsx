// src/app/system-admin/redis/page.tsx
// Redis monitoring page. Consumes /api/system-admin/redis.
//
// Note: reports honestly when Redis is unreachable; never fabricates metrics.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Database, AlertCircle, CheckCircle, HardDrive, RotateCw, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface RedisData {
  available: boolean;
  source: string;
  error?: string;
  redis: {
    status: string;
    latency: number | null;
    error?: string;
  };
}

export default function RedisPage() {
  const [data, setData] = React.useState<RedisData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  const [pinging, setPinging] = React.useState(false);
  const [pingError, setPingError] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/redis", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load Redis health"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const refresh = () => {
    setLoading(true);
    setError(undefined);
    fetch("/api/system-admin/redis", { cache: "no-store" })
      .then(async (r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((json) => { setData(json); setError(undefined); })
      .catch((err) => { setError(err instanceof Error ? err.message : "Failed to load Redis health"); })
      .finally(() => { setLoading(false); });
  };

  async function handlePing() {
    setPingError(undefined);
    setPinging(true);
    try {
      const res = await fetch("/api/system-admin/redis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ping" }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      // Refresh the displayed data after a successful ping.
      refresh();
    } catch (err) {
      setPingError(err instanceof Error ? err.message : "Redis ping failed");
    } finally {
      setPinging(false);
    }
  }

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
          value={loading ? "—" : data?.source ?? "—"}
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
          <div className="flex items-center gap-2">
            <button
              onClick={refresh}
              disabled={loading || !data?.available}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sys-neutral-border bg-transparent text-sys-text-muted text-xs font-medium hover:bg-sys-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? <RotateCw className="h-3 w-3 animate-spin" /> : <AlertCircle className="h-3 w-3" />} Refresh
            </button>
            {pingError && (
              <div className="p-1 rounded-md border border-sys-critical-border/30 bg-sys-critical-bg/50 text-sys-critical-600 text-xs">
                {pingError}
              </div>
            )}
            <button
              onClick={handlePing}
              disabled={pinging || !data?.available}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sys-neutral-border bg-transparent text-sys-text-muted text-xs font-medium hover:bg-sys-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {pinging ? <RotateCw className="h-3 w-3 animate-spin" /> : <AlertTriangle className="h-3 w-3" />}
              {pinging ? "Pinging…" : "Ping"}
            </button>
          </div>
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
                  Redis is not reporting as available through /api/system-admin/redis.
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

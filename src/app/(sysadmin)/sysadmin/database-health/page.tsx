"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { useAuthStore } from "@/stores/authStore";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { Database, AlertTriangle } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface DbHealthData {
  status: string;
  latencyMs: number | null;
  databaseSize: string | null;
  connections: { total: number; active: number } | null;
  longestQuery: number | null;
  cacheHitRatio: number | null;
}

function DatabaseHealthInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "sysadmin") as Role;

  const { data, loading, error, refresh } = useApiResource<
    { success: boolean; data: DbHealthData }
  >("/api/sysadmin/database-health", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !data;
  const d = (data as { success: boolean; data: DbHealthData } | null)?.data;

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 min-w-0">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="PostgreSQL Database Telemetry"
        purpose="Inspect database latency, active connection pool utilization, cache hit ratio, and slow-running queries."
        statusSummary={`${data?.data?.status ?? "Database"} status with latency ${data?.data?.latencyMs != null ? data.data.latencyMs + "ms" : "optimal"} and cache hit ratio ${data?.data?.cacheHitRatio != null ? data.data.cacheHitRatio + "%" : "healthy"}.`}
        why="PostgreSQL database responsiveness is essential for real-time turnstile validation, pass issuance, and audit record writes."
        primaryAction={{ label: "Backup Status", href: "/sysadmin/backup" }}
        secondaryAction={{ label: "Docker Services", href: "/sysadmin/docker-services" }}
      />
      <div>
        <p className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <Database className="w-6 h-6 text-action-info" />
          Database Health
        </p>
        <p className="text-xs text-text-muted mt-1">
          PostgreSQL connectivity, sizing, connections, cache efficiency and query depth.
          Backup &amp; retention policies live under Backup Status and Data Governance.
        </p>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-text-muted">
          Signed in as <span className="font-mono text-text-secondary">{role}</span>
        </p>
      </div>

      {error && (
        <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning">
          <AlertTriangle className="w-4 h-4 inline mr-2" />
          Database health data unavailable: {error}
        </div>
      )}

      <WidgetBoundary title="Database Health">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 min-w-0">
          {busy ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl bg-bg-elevated/40" />
            ))
          ) : (
            <>
              <div className="surface-card bg-bg-base p-4 min-w-0">
                <p className="text-xs text-text-muted uppercase">Connectivity</p>
                <p className={`mt-1 text-xl font-bold ${d?.status === "healthy" ? "text-action-success" : "text-action-danger"}`}>
                  {d?.status ?? "unknown"}
                </p>
                <p className="text-xs text-text-muted">
                  {d?.latencyMs != null ? `${d.latencyMs} ms round-trip` : "latency unavailable"}
                </p>
              </div>
              <div className="surface-card bg-bg-base p-4 min-w-0">
                <p className="text-xs text-text-muted uppercase">Database Size</p>
                <p className="mt-1 text-xl font-bold text-action-info">{d?.databaseSize ?? "N/A"}</p>
                <p className="text-xs text-text-muted">pg_database_size(current)</p>
              </div>
              <div className="surface-card bg-bg-base p-4 min-w-0">
                <p className="text-xs text-text-muted uppercase">Connections</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {d?.connections ? `${d.connections.active} / ${d.connections.total}` : "N/A"}
                </p>
                <p className="text-xs text-text-muted">active / total sessions</p>
              </div>
              <div className="surface-card bg-bg-base p-4 min-w-0">
                <p className="text-xs text-text-muted uppercase">Longest Query</p>
                <p className="mt-1 text-xl font-bold text-action-warning">
                  {d?.longestQuery != null ? `${d.longestQuery}s` : "idle"}
                </p>
                <p className="text-xs text-text-muted">active query running time</p>
              </div>
              <div className="surface-card bg-bg-base p-4 min-w-0">
                <p className="text-xs text-text-muted uppercase">Cache Hit Ratio</p>
                <p className="mt-1 text-xl font-bold text-action-success">
                  {d?.cacheHitRatio != null ? `${d.cacheHitRatio}%` : "N/A"}
                </p>
                <p className="text-xs text-text-muted">shared buffers hit / read</p>
              </div>
              <div className="surface-card bg-bg-base p-4 min-w-0">
                <p className="text-xs text-text-muted uppercase">Data &amp; Backups</p>
                <p className="mt-1 text-xl font-bold text-text-secondary">Governed</p>
                <p className="text-xs text-text-muted">See Backup Status for dump freshness</p>
              </div>
            </>
          )}
        </div>
      </WidgetBoundary>
      <DrillDownNav links={ [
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

export default function DatabaseHealthPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <Suspense fallback={<PageLoading />}>
        <DatabaseHealthInner />
      </Suspense>
    </AuthGuard>
  );
}

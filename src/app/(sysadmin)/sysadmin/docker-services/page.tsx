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
import { DockerFleetPanel } from "@/components/sysadmin/cejos/DockerFleetPanel";
import { DualThroughputCurve } from "@/components/sysadmin/kit/viz";
import { ObservabilityStackPanel } from "@/components/sysadmin/cejos/ObservabilityStackPanel";
import { AlertTriangle, Container } from "lucide-react";
import { SysAdminGroupTrace } from "@/components/nav/level4/SysAdminGroupTrace";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface ServicesData {
  status?: string;
  services?: Record<string, unknown>;
  redis?: { status: string };
  database?: { status: string; latencyMs: number };
  gateways?: { status: string; online: number; offline: number; total: number };
  containers: Array<{
    name: string;
    running: boolean;
    cpuPercent: number;
    memoryBytes: number;
    restartsLastHour: number;
  }> | null;
  containersError?: string | null;
  servicesError?: string;
}

function formatBytes(n: number): string {
  if (n <= 0) return "0";
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function DockerServicesInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "sysadmin") as Role;

  const { data, loading, error, refresh } = useApiResource<
    { success: boolean; data: ServicesData }
  >("/api/sysadmin/services", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !data;
  const d = (data as { success: boolean; data: ServicesData } | null)?.data;

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 min-w-0">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="Docker Fleet & Container Health"
        purpose="Monitor Docker container liveness, CPU and memory usage, crash restarts, and app-level service health."
        statusSummary={`${d?.containers?.filter((c) => c.running).length ?? 0} of ${d?.containers?.length ?? 0} Docker containers currently running with liveness checks passing.`}
        why="Container infrastructure supports campus API backends, Redis workers, and real-time socket gateways; restarts indicate unhandled crashes."
        primaryAction={{ label: "Application Health", href: "/sysadmin/application-health" }}
        secondaryAction={{ label: "Database Health", href: "/sysadmin/database-health" }}
      />
      <div>
        <p className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <Container className="w-6 h-6 text-action-danger" />
          Docker &amp; Service Status
        </p>
        <p className="text-xs text-text-muted mt-1">
          Container liveness and app-level service checks. Host-level Prometheus charts are in
          the fleet panel below.
        </p>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-text-muted">
          Signed in as <span className="font-mono text-text-secondary">{role}</span>
        </p>
      </div>

      {/* L4 system & audit traces strip */}
      <SysAdminGroupTrace
        groupLabel="System & Audit Traces"
        links={[
          { label: "Docker Containers", href: "/sysadmin/docker-services" },
          { label: "PostgreSQL Database", href: "/sysadmin/database-health" },
          { label: "Redis Worker", href: "/sysadmin/redis-worker" },
          { label: "Audit Logs", href: "/sysadmin/audit" },
        ]}
      />

      {error && (
        <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning">
          <AlertTriangle className="w-4 h-4 inline mr-2" />
          Service status unavailable: {error}
        </div>
      )}

      {/* App-level service + container summary */}
      <WidgetBoundary title="Services & Containers">
        <div className="bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-text-primary">Service &amp; Container Status</span>
            <span
              className={`text-xs font-bold px-2 py-0.5 "healthy" "text-action-success" "degraded" "text-action-warning" "text-text-muted" "healthy" "text-action-success" "degraded" "text-action-warning" "text-text-muted"`}
            >
              {d?.status ?? "loading"}
            </span>
          </div>

          {busy ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse bg-bg-elevated/40" />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-border/50 min-w-0">
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-text-secondary">PostgreSQL</p>
                  <p className="text-xs text-text-muted">
                    {d?.database ? `latency ${d.database.latencyMs} ms` : "latency n/a"}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold px-2 py-0.5 "healthy" "text-action-success" "text-action-danger" "healthy" "text-action-success" "text-action-danger"`}
                >
                  {d?.database?.status ?? "unknown"}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-text-secondary">Redis (cache)</p>
                  <p className="text-xs text-text-muted">shared cache layer</p>
                </div>
                <span
                  className={`text-xs font-bold px-2 py-0.5 "healthy" "text-action-success" "text-action-warning" "healthy" "text-action-success" "text-action-warning"`}
                >
                  {d?.redis?.status ?? "unknown"}
                </span>
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-text-secondary">Gateways (edge nodes)</p>
                  <p className="text-xs text-text-muted">
                    {d?.gateways
                      ? `${d.gateways.online} online / ${d.gateways.offline} offline of ${d.gateways.total}`
                      : "no gateway data"}
                  </p>
                </div>
                <span
                  className={`text-xs font-bold px-2 py-0.5 "healthy" "text-action-success" "text-action-warning" "healthy" "text-action-success" "text-action-warning"`}
                >
                  {d?.gateways?.status ?? "unknown"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Containers table */}
        <div className="bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-text-primary">Containers</span>
            <span className="text-xs text-text-muted">
              {d?.containers ? `${d.containers.length} tracked` : "not available"}
            </span>
          </div>
          {busy ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse bg-bg-elevated/40" />
              ))}
            </div>
          ) : !d?.containers ? (
            <div className="p-6 text-center min-w-0">
              <p className="text-sm text-text-muted">
                Container telemetry requires the host Prometheus/cAdvisor exporter.
              </p>
              <p className="text-xs text-text-muted max-w-md mx-auto mt-1">
                {d?.containersError
                  ? `Exporter unreachable: ${d.containersError}`
                  : "No container data in this environment."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-left text-sm min-w140">
                <thead>
                  <tr className="border-b border-border text-xs text-text-muted uppercase">
                    <th className="px-4 py-2 font-medium">Container</th>
                    <th className="px-3 py-2 font-medium">State</th>
                    <th className="px-3 py-2 font-medium">CPU</th>
                    <th className="px-3 py-2 font-medium">Memory</th>
                    <th className="px-3 py-2 font-medium">Restarts (1h)</th>
                  </tr>
                </thead>
                <tbody>
                  {d.containers.map((c) => (
                    <tr key={c.name} className="border-b border-border/50">
                      <td className="px-4 py-2 font-mono text-xs text-text-secondary">{c.name}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 "text-action-success" "text-action-danger" "text-action-success" "text-action-danger"`}
                        >
                          {c.running ? "running" : "stopped"}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-text-secondary">{c.cpuPercent}%</td>
                      <td className="px-3 py-2 text-text-secondary">{formatBytes(c.memoryBytes)}</td>
                      <td className="px-3 py-2 text-text-secondary">
                        {c.restartsLastHour > 0 ? (
                          <span className="text-action-warning">{c.restartsLastHour}</span>
                        ) : (
                          "0"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </WidgetBoundary>

      {/* Host-level Prometheus fleet charts (existing panel) */}
      <DockerFleetPanel />

      {/* API throughput + p95 latency (DevOps dual-series, real Prometheus) */}
      <WidgetBoundary title="Throughput & Latency">
        <DualThroughputCurve primaryLabel="Throughput (req/s)" secondaryLabel="p95 latency (ms)" windowLabel="last 1h" />
      </WidgetBoundary>

      {/* Full Observability Stack + Live Loki Container Logs */}
      <ObservabilityStackPanel />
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

export default function DockerServicesPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <Suspense fallback={<PageLoading />}>
        <DockerServicesInner />
      </Suspense>
    </AuthGuard>
  );
}

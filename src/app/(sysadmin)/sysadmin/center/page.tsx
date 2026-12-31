"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /sysadmin/center — System Administration Center.
 *
 * Restructured to read from the unified /api/sysadmin/state endpoint
 * (infrastructure + database + redis sections) plus /api/sysadmin/network
 * and /api/sysadmin/logs for network-specific probes and log streams.
 * No more 4-parallel-fetch pattern — observability fields are now
 * server-aggregated in state.
 */
import { useState } from "react";
import { useSysadminState } from "@/hooks/useSysadminState";
import { useApiResource } from "@/hooks/useApiResource";
import type { SysadminState } from "@/app/api/sysadmin/state/route";

interface NetworkData {
  internal_services: {
    web_health: { ok: boolean; status: number | null };
    caddy_proxy: { ok: boolean; status: number | null };
    prometheus: { ok: boolean; status: number | null };
  };
  cloudflare_tunnel: { reachable: boolean; via_caddy: boolean };
  prometheus_scrapes: {
    reachable: boolean;
    targets_up: number;
    targets_down: number;
    targets: Array<{ job: string; instance: string; up: boolean; last_error: string | null }>;
  };
  last_checked_at: string;
}

interface LogsData {
  collected_at: string;
  security_alerts: Array<{ id: string; alert_type: string; severity: string; status: string; message: string; created_at: string }>;
  audit_events: Array<{ id: string; action: string; role: string; created_at: string }>;
  worker_errors: Array<{ job_name: string; last_status: string; last_error: string | null; last_run_at: string }>;
}

type TabKey = "overview" | "database" | "redis" | "network" | "logs" | "workers";

export default function SysadminCenterPage() {
  const [tab, setTab] = useState<TabKey>("overview");
  const { state: sysState, loading: sysLoading, error: sysError, refetch } = useSysadminState();
  const { data: networkData, loading: netLoading } = useApiResource<NetworkData>("/api/sysadmin/network", { ttlMs: 30_000 });
  const { data: logsData } = useApiResource<LogsData>("/api/sysadmin/logs", { ttlMs: 30_000 });

  const infra = sysState?.observability.infrastructure ?? null;
  const redis = sysState?.observability.redis ?? null;
  const db = sysState?.observability.database ?? null;
  const network = networkData;
  const logs = logsData;

  const fmtBytes = (b: number) => {
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
    if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
    return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
  };

  if (sysLoading || netLoading) {
    return <div className="p-6 text-sm text-text-primary">Loading System Administration Center…</div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">System Administration Center</h1>
          <p className="text-xs text-text-primary">
            {infra?.hostname ?? "unknown host"} • Updated:{" "}
            {new Date(network?.last_checked_at ?? Date.now()).toISOString().slice(0, 19).replace("T", " ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {(["overview", "database", "redis", "network", "logs", "workers"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-2.5 py-1 text-xs font-medium ${
                tab === k ? "bg-action-primary text-text-primary" : "bg-bg-surface text-text-primary"
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      {sysError && (
        <div role="alert" className="bg-rose-500/10 p-3 text-xs text-rose-400">
          {sysError}
          <button type="button" onClick={refetch} className="ml-2 text-rose-400 underline">
            Retry
          </button>
        </div>
      )}

      {tab === "overview" && !!infra && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="p-4">
            <p className="text-xs font-medium text-text-primary">Host Uptime</p>
            <p className="text-2xl font-bold text-text-primary">{Math.round(infra.uptimeSeconds / 3600)}h</p>
            <p className="text-xs text-text-primary">
              Load: {infra.loadAvg.map((n) => n.toFixed(2)).join(" ")} • {infra.cpuCount} CPUs
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-text-primary">Memory</p>
            <p className="text-2xl font-bold text-text-primary">{infra.memory.usedPercent}%</p>
            <p className="text-xs text-text-primary">{fmtBytes(infra.memory.totalBytes)} total</p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-text-primary">PostgreSQL</p>
            <p className="text-2xl font-bold text-text-primary">
              {db ? `${db.connections.active} active` : "—"}
            </p>
            <p className="text-xs text-text-primary">
              {db ? `${db.connections.total} total / ${db.connections.idle} idle` : "unavailable"}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-text-primary">Redis</p>
            <p className="text-2xl font-bold text-text-primary">
              {redis?.reachable ? "ONLINE" : "OFFLINE"}
            </p>
            <p className="text-xs text-text-primary">{redis?.source ?? "—"}</p>
          </div>
        </div>
      )}

      {tab === "database" && !!db && (
        <div className="space-y-3">
          <div className="p-4">
            <p className="text-sm font-bold text-text-primary">PostgreSQL Connections</p>
            <div className="mt-2 grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-text-primary">Total</p>
                <p className="text-xl font-mono text-text-primary">{db.connections.total}</p>
              </div>
              <div>
                <p className="text-xs text-text-primary">Active</p>
                <p className="text-xl font-mono text-text-primary">{db.connections.active}</p>
              </div>
              <div>
                <p className="text-xs text-text-primary">Idle</p>
                <p className="text-xl font-mono text-text-primary">{db.connections.idle}</p>
              </div>
            </div>
            {db.dbSizeBytes !== null && db.dbSizeBytes > 0 && (
              <p className="mt-2 text-xs text-text-primary">DB size: {fmtBytes(db.dbSizeBytes)}</p>
            )}
            {db.lockCount > 0 && (
              <p className="mt-1 text-xs text-amber-400">{db.lockCount} pending locks</p>
            )}
          </div>
        </div>
      )}

      {tab === "redis" && !!redis && (
        <div className="space-y-3">
          <div className="p-4">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${redis.reachable ? "bg-emerald-500" : "bg-rose-500"}`} />
              <p className="text-sm font-bold text-text-primary">
                Redis {redis.reachable ? "ONLINE" : "OFFLINE"} ({redis.source})
              </p>
            </div>
            {redis.latencyMs !== null && <p className="mt-1 text-xs text-text-primary">Latency: {redis.latencyMs}ms</p>}
          </div>
          {redis.memory && (
            <div className="p-4">
              <p className="text-xs font-medium text-text-primary">Memory</p>
              <p className="text-lg font-mono text-text-primary">
                {redis.memory.usedPercent !== null ? `${redis.memory.usedPercent}%` : "—"}
              </p>
            </div>
          )}
        </div>
      )}

      {tab === "network" && !!network && (
        <div className="space-y-3">
          <div className="p-4">
            <p className="text-sm font-bold text-text-primary">Internal Services</p>
            <div className="mt-2 space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${network.internal_services.web_health.ok ? "bg-emerald-500" : "bg-rose-500"}`} />
                <span className="font-mono">web health</span>
                <span className="text-text-primary">{network.internal_services.web_health.ok ? "OK" : "DOWN"}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${network.internal_services.caddy_proxy.ok ? "bg-emerald-500" : "bg-rose-500"}`} />
                <span className="font-mono">caddy proxy</span>
                <span className="text-text-primary">{network.internal_services.caddy_proxy.ok ? "OK" : "DOWN"}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${network.internal_services.prometheus.ok ? "bg-emerald-500" : "bg-rose-500"}`} />
                <span className="font-mono">prometheus</span>
                <span className="text-text-primary">{network.internal_services.prometheus.ok ? "OK" : "DOWN"}</span>
              </div>
            </div>
          </div>
          <div className="p-4">
            <p className="text-sm font-bold text-text-primary">Cloudflare Tunnel</p>
            <div className="mt-1 flex items-center gap-2 text-xs">
              <span className={`w-2 h-2 rounded-full ${network.cloudflare_tunnel.reachable ? "bg-emerald-500" : "bg-rose-500"}`} />
              <span>{network.cloudflare_tunnel.reachable ? "Reachable via caddy" : "Unreachable"}</span>
            </div>
          </div>
          {network.prometheus_scrapes.reachable && (
            <div className="p-4">
              <p className="text-sm font-bold text-text-primary">Prometheus Scrape Targets</p>
              <p className="text-xs text-text-primary mt-1">
                {network.prometheus_scrapes.targets_up} up / {network.prometheus_scrapes.targets_down} down
              </p>
              {network.prometheus_scrapes.targets.filter((t) => !t.up).length > 0 && (
                <div className="mt-2 space-y-1">
                  {network.prometheus_scrapes.targets
                    .filter((t) => !t.up)
                    .map((t) => (
                      <div key={`${t.job}-${t.instance}`} className="flex justify-between text-xs text-rose-400">
                        <span>{t.job} ({t.instance})</span>
                        <span className="text-text-primary">{t.last_error ?? "down"}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "logs" && !!logs && (
        <div className="space-y-3">
          {logs.security_alerts.length > 0 && (
            <div className="p-4">
              <p className="text-sm font-bold text-text-primary">Security Alerts ({logs.security_alerts.length})</p>
              <div className="mt-2 space-y-1">
                {logs.security_alerts.slice(0, 10).map((a) => (
                  <div key={a.id} className="text-xs">
                    <span className={`font-mono ${a.severity === "critical" ? "text-rose-400" : "text-amber-400"}`}>
                      [{a.severity}]
                    </span>{" "}
                    <span className="text-text-primary">{a.message}</span>
                    <span className="ml-2 text-text-primary">{a.created_at.slice(0, 19).replace("T", " ")}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {logs.audit_events.length > 0 && (
            <div className="p-4">
              <p className="text-sm font-bold text-text-primary">Recent Audit Events</p>
              <div className="mt-2 space-y-1">
                {logs.audit_events.slice(0, 10).map((e) => (
                  <div key={e.id} className="text-xs flex justify-between">
                    <span>
                      <span className="font-mono text-text-primary">[{e.role}]</span> {e.action}
                    </span>
                    <span className="text-text-primary">{e.created_at.slice(0, 19).replace("T", " ")}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {logs.worker_errors.length > 0 && (
            <div className="p-4">
              <p className="text-sm font-bold text-text-primary">Worker Job Errors ({logs.worker_errors.length})</p>
              <div className="mt-2 space-y-1">
                {logs.worker_errors.map((e) => (
                  <div key={e.job_name} className="text-xs">
                    <span className="font-mono text-rose-400">{e.job_name}</span>{" "}
                    <span className="text-text-primary">{e.last_error}</span>
                    <span className="ml-2 text-text-primary">{e.last_run_at?.slice(0, 19).replace("T", " ")}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {logs.security_alerts.length === 0 && logs.audit_events.length === 0 && logs.worker_errors.length === 0 && (
            <div className="border rounded-lg p-6 text-center text-sm text-text-primary bg-bg-surface">
              No recent log entries found.
            </div>
          )}
        </div>
      )}

      {tab === "workers" && (
        <div className="p-4">
          Worker job heartbeats: see{" "}
          <a href="/sysadmin/jobs" className="text-primary underline">
            /sysadmin/jobs
          </a>{" "}
          for the full dead-man&apos;s-switch view.
        </div>
      )}      <DrillDownNav links={ [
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

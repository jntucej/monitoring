"use client";

import { useState } from "react";
import {
  Activity, Database, Network, HardDrive, Shield, Cpu, Container,
  Clock, GitBranch, FileText, Map as MapIcon, Usb, ScrollText,
  TrendingUp, Rocket, Users, AlertTriangle, RefreshCw, CheckCircle2,
  XCircle, Server, Bot, Gauge,
} from "lucide-react";
import { useSysadminSystemData } from "./useSysadminSystemData";

/**
 * SystemDiagnostics — renders the ~28 "pending" /api/sysadmin endpoints that
 * the main Mission Control UI had not yet wired up, so /sysadmin is 100%
 * connected to the backend. Every value is live; nothing is hardcoded.
 */

type Tab =
  | "infrastructure" | "monitoring" | "backup" | "security"
  | "topology" | "observability" | "roles";

const TABS: Array<{ id: Tab; label: string; icon: typeof Activity }> = [
  { id: "infrastructure", label: "Infrastructure", icon: Server },
  { id: "monitoring", label: "Monitoring", icon: Gauge },
  { id: "backup", label: "Backup & Storage", icon: HardDrive },
  { id: "security", label: "Security & Policy", icon: Shield },
  { id: "topology", label: "Topology", icon: MapIcon },
  { id: "observability", label: "Observability", icon: Activity },
  { id: "roles", label: "Roles", icon: Users },
];

function Card({ title, icon: Icon, children, badge }: {
  title: string; icon: any; children: React.ReactNode; badge?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-text-tertiary" />
          <h3 className="text-sm font-medium text-text-primary">{title}</h3>
        </div>
        {badge}
      </div>
      {children}
    </div>
  );
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-border/40 py-1.5 text-xs last:border-0">
      <span className="text-text-tertiary">{k}</span>
      <span className="font-medium tabular-nums text-text-primary">{v}</span>
    </div>
  );
}

function StatusDot({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
      ok ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"
    }`}>
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-red-500"}`} />
      {label}
    </span>
  );
}

function EmptyState({ label = "No data" }: { label?: string }) {
  return <div className="py-4 text-center text-xs text-text-tertiary">{label}</div>;
}

export function SystemDiagnostics() {
  const { data, errors, loading, reload } = useSysadminSystemData();
  const [tab, setTab] = useState<Tab>("infrastructure");

  const errCount = Object.keys(errors).length;

  return (
    <div className="space-y-4">
      {/* Tab bar */}
      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-blue-500/10 text-blue-600"
                  : "text-text-secondary hover:bg-bg-hover"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
        <button
          onClick={reload}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-text-tertiary hover:bg-bg-hover"
          aria-label="Refresh all"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {errCount > 0 ? `Retry (${errCount})` : "Refresh"}
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-text-tertiary">
          Loading system diagnostics…
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* ── INFRASTRUCTURE ─────────────────────────────── */}
          {tab === "infrastructure" && (
            <>
              <Card title="Service Center" icon={Server} badge={data.center && <StatusDot ok label="LIVE" />}>
                {data.center ? (
                  <div>
                    <KV k="Collected at" v={data.center.collected_at ? new Date(data.center.collected_at).toLocaleTimeString() : "—"} />
                    <KV k="Database" v={String(data.center.database?.status ?? "—")} />
                    <KV k="Workers" v={data.center.workers?.length ?? 0} />
                    <KV k="Backups" v={data.center.backups?.length ?? 0} />
                  </div>
                ) : <EmptyState label="Service center unavailable" />}
              </Card>

              <Card title="Live Services" icon={Container} badge={data.services && <StatusDot ok label="LIVE" />}>
                {data.services?.containers?.length ? (
                  <div className="space-y-1">
                    {data.services.containers.slice(0, 6).map((c: any) => (
                      <div key={c.name} className="flex items-center justify-between text-xs">
                        <span className="font-mono text-text-primary">{c.name}</span>
                        <StatusDot ok={(c.status === "running") || (c.state === "running")} label={c.status ?? c.state ?? "unknown"} />
                      </div>
                    ))}
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Network & Tunnel" icon={Network}>
                {data.network ? (
                  <div>
                    <KV k="Cloudflare Tunnel" v={String(data.network.cloudflare_tunnel?.status ?? "—")} />
                    <KV k="Internal Services" v={data.network.internal_services?.length ?? 0} />
                    <KV k="Prometheus Scrapes" v={data.network.prometheus_scrapes?.length ?? 0} />
                    <KV k="Last Checked" v={data.network.last_checked_at ? new Date(data.network.last_checked_at).toLocaleTimeString() : "—"} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Database Health" icon={Database} badge={
                data.databaseHealth ? <StatusDot ok={data.databaseHealth.status === "HEALTHY" || data.databaseHealth.status === "healthy"} label={String(data.databaseHealth.status)} /> : undefined
              }>
                {data.databaseHealth ? (
                  <div>
                    <KV k="Latency" v={`${data.databaseHealth.latencyMs ?? "—"} ms`} />
                    <KV k="Size" v={data.databaseHealth.databaseSize ?? "—"} />
                    <KV k="Connections" v={data.databaseHealth.connections ?? "—"} />
                    <KV k="Cache Hit" v={data.databaseHealth.cacheHitRatio ?? "—"} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Redis" icon={Database} badge={
                data.redis ? <StatusDot ok={!!data.redis.reachable} label={data.redis.reachable ? "REACHABLE" : "DOWN"} /> : undefined
              }>
                {data.redis ? (
                  <div>
                    <KV k="Latency" v={`${data.redis.latency_ms ?? "—"} ms`} />
                    <KV k="Memory" v={data.redis.memory?.used ?? "—"} />
                    <KV k="Clients" v={data.redis.clients ?? "—"} />
                    <KV k="Keyspace" v={data.redis.keyspace ?? "—"} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Redis Worker + Grafana" icon={Cpu}>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <StatusDot ok={!!data.redisWorker?.worker} label={`Worker: ${data.redisWorker?.worker ?? "down"}`} />
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusDot ok={!!data.grafanaHealth?.reachable} label={`Grafana: ${data.grafanaHealth?.reachable ? data.grafanaHealth.version ?? "OK" : (data.grafanaHealth?.error ?? "unreachable")}`} />
                  </div>
                </div>
              </Card>
            </>
          )}

          {/* ── MONITORING ─────────────────────────────────── */}
          {tab === "monitoring" && (
            <>
              <Card title="Autonomous Monitoring" icon={Bot} badge={data.autonomousMonitoring && <StatusDot ok label="LIVE" />}>
                {data.autonomousMonitoring ? (
                  <div>
                    <KV k="Gate Mode" v={String(data.autonomousMonitoring.gateMode ?? "—")} />
                    <KV k="Containers" v={data.autonomousMonitoring.containers?.length ?? 0} />
                    <KV k="Gate Jobs" v={data.autonomousMonitoring.gateJobs?.length ?? 0} />
                    <KV k="Findings" v={data.autonomousMonitoring.findings?.length ?? 0} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Worker Jobs" icon={Clock} badge={
                data.workerJobs ? <StatusDot ok={data.workerJobs.all_fresh} label={`${data.workerJobs.stale_count ?? 0} stale`} /> : undefined
              }>
                {data.workerJobs ? (
                  <div>
                    <KV k="Total Jobs" v={data.workerJobs.jobs?.length ?? 0} />
                    <KV k="All Fresh" v={data.workerJobs.all_fresh ? "Yes" : "No"} />
                    <KV k="Stale" v={data.workerJobs.stale_count ?? 0} />
                    <KV k="Error" v={data.workerJobs.error_count ?? 0} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Agent / Ops Status" icon={Gauge} badge={
                data.agentStatus ? <StatusDot ok={!!data.agentStatus.reachable} label={data.agentStatus.reachable ? "REACHABLE" : "DOWN"} /> : undefined
              }>
                {data.agentStatus ? (
                  <div>
                    <KV k="Uptime" v={`${data.agentStatus.uptime_s ?? "—"}s`} />
                    <KV k="Registered Ops" v={data.agentStatus.registered_ops?.length ?? 0} />
                    <KV k="AI Status" v={String(data.agentStatus.ai_status ?? "—")} />
                  </div>
                ) : <EmptyState />}
              </Card>
            </>
          )}

          {/* ── BACKUP & STORAGE ───────────────────────────── */}
          {tab === "backup" && (
            <>
              <Card title="Backup Status" icon={HardDrive} badge={
                data.backupStatus ? <StatusDot ok={!data.backupStatus.stale} label={data.backupStatus.stale ? "STALE" : "FRESH"} /> : undefined
              }>
                {data.backupStatus ? (
                  <div>
                    <KV k="Source" v={String(data.backupStatus.source ?? "—")} />
                    <KV k="Last Backup" v={data.backupStatus.lastBackup ? new Date(data.backupStatus.lastBackup).toLocaleString() : "—"} />
                    <KV k="Age" v={`${data.backupStatus.lastBackupAgeHours ?? "—"}h`} />
                    <KV k="Daily" v={String(data.backupStatus.daily?.enabled ?? "—")} />
                    <KV k="Weekly" v={String(data.backupStatus.weekly?.enabled ?? "—")} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Backup Repo" icon={Database}>
                {data.backupRepo ? (
                  <div>
                    <KV k="Snapshots" v={data.backupRepo.snapshots?.length ?? 0} />
                    <KV k="Manifests" v={data.backupRepo.manifests?.length ?? 0} />
                    <KV k="Devices" v={data.backupRepo.devices?.length ?? 0} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Backup Maintenance" icon={RefreshCw}>
                {data.backupMaintenance ? (
                  <div>
                    <KV k="Policies" v={data.backupMaintenance.policies?.length ?? 0} />
                    <KV k="Executions" v={data.backupMaintenance.executions?.length ?? 0} />
                    <KV k="Restore Tests" v={data.backupMaintenance.restore_tests?.length ?? 0} />
                    <KV k="Artifacts" v={data.backupMaintenance.artifacts?.length ?? 0} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Storage Devices" icon={HardDrive}>
                {data.storageDevices?.devices?.length ? (
                  <div className="space-y-1">
                    {data.storageDevices.devices.map((d: any) => (
                      <div key={d.id ?? d.key} className="flex items-center justify-between text-xs">
                        <span className="font-mono text-text-primary">{d.key ?? d.id ?? "device"}</span>
                        <StatusDot ok={d.status !== "error"} label={String(d.status ?? d.state ?? "ok")} />
                      </div>
                    ))}
                  </div>
                ) : <EmptyState />}
              </Card>
            </>
          )}

          {/* ── SECURITY & POLICY ──────────────────────────── */}
          {tab === "security" && (
            <>
              <Card title="Security Posture" icon={Shield} badge={
                data.securityPosture ? <StatusDot ok={(data.securityPosture.score ?? 0) >= 80} label={`Score ${data.securityPosture.score ?? "—"}`} /> : undefined
              }>
                {data.securityPosture ? (
                  <div>
                    <KV k="Overall" v={String(data.securityPosture.overall ?? "—")} />
                    <KV k="Checks" v={data.securityPosture.checks?.length ?? 0} />
                    <KV k="Generated" v={data.securityPosture.generatedAt ? new Date(data.securityPosture.generatedAt).toLocaleString() : "—"} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Code of Conduct Policies" icon={FileText}>
                {data.conduct ? (
                  <div>
                    <KV k="Source" v={String(data.conduct.source ?? "—")} />
                    <KV k="Total Policies" v={data.conduct.total ?? 0} />
                    <KV k="Listed" v={data.conduct.policies?.length ?? 0} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="RLS Drift" icon={GitBranch} badge={
                errors["/api/sysadmin/rls/drift"] ? <XCircle className="h-4 w-4 text-red-500" /> : undefined
              }>
                {data.rlsDrift ? (
                  <div className="text-xs text-text-secondary">
                    <pre className="whitespace-pre-wrap rounded bg-bg-base p-2">{JSON.stringify(data.rlsDrift, null, 2).slice(0, 600)}</pre>
                  </div>
                ) : <EmptyState label={errors["/api/sysadmin/rls/drift"] ? `RLS drift unavailable (${errors["/api/sysadmin/rls/drift"]})` : "No drift"} />}
              </Card>
            </>
          )}

          {/* ── TOPOLOGY ──────────────────────────────────── */}
          {tab === "topology" && (
            <>
              <Card title="Campus Topology" icon={MapIcon}>
                {data.topology ? (
                  <div>
                    <KV k="Departments" v={data.topology.departments?.length ?? 0} />
                    {data.topology.note && <p className="mt-2 text-[11px] text-text-tertiary">{data.topology.note}</p>}
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="USB Discovery" icon={Usb}>
                {data.usbDiscovery ? (
                  <div>
                    <KV k="Discovered" v={data.usbDiscovery.discovered ?? 0} />
                    <KV k="Registered" v={data.usbDiscovery.registered ?? 0} />
                    <KV k="Timestamp" v={data.usbDiscovery.timestamp ? new Date(data.usbDiscovery.timestamp).toLocaleString() : "—"} />
                  </div>
                ) : <EmptyState />}
              </Card>
            </>
          )}

          {/* ── OBSERVABILITY ──────────────────────────────── */}
          {tab === "observability" && (
            <>
              <Card title="Agent Traces" icon={ScrollText}>
                {data.agentTraces?.traces?.length ? (
                  <div className="space-y-1">
                    {data.agentTraces.traces.slice(0, 5).map((t: any, i: number) => (
                      <div key={i} className="flex items-center justify-between text-xs">
                        <span className="font-mono text-text-primary">{t.agent ?? t.name ?? "agent"}</span>
                        <span className="text-text-tertiary">{t.status ?? t.state ?? "—"}</span>
                      </div>
                    ))}
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Security & Audit Logs" icon={ScrollText}>
                {data.logs ? (
                  <div>
                    <KV k="Security Alerts" v={data.logs.security_alerts?.length ?? 0} />
                    <KV k="Audit Events" v={data.logs.audit_events?.length ?? 0} />
                    <KV k="Worker Errors" v={data.logs.worker_errors?.length ?? 0} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Forecasts" icon={TrendingUp}>
                {data.forecasts ? (
                  <div>
                    <KV k="Snapshots" v={data.forecasts.ledger?.length ?? 0} />
                    <KV k="Forecasts" v={data.forecasts.forecasts?.length ?? 0} />
                  </div>
                ) : <EmptyState />}
              </Card>

              <Card title="Deployments" icon={Rocket}>
                {data.deployments?.deployments?.length ? (
                  <div className="space-y-1">
                    {data.deployments.deployments.slice(0, 4).map((d: any) => (
                      <div key={d.id ?? d.key} className="flex items-center justify-between text-xs">
                        <span className="font-mono text-text-primary">{d.name ?? d.key ?? "deployment"}</span>
                        <StatusDot ok={d.status !== "failed"} label={String(d.status ?? d.state ?? "ok")} />
                      </div>
                    ))}
                  </div>
                ) : <EmptyState />}
              </Card>
            </>
          )}

          {/* ── ROLES ──────────────────────────────────────── */}
          {tab === "roles" && (
            <Card title="Role Hierarchy Graph" icon={Users} badge={
              data.rolesGraph ? <StatusDot ok label={`LIVE · ${data.rolesGraph.totals?.roles ?? 0} roles`} /> : undefined
            }>
              {data.rolesGraph ? (
                <div>
                  <KV k="Root Role" v={String(data.rolesGraph.root ?? "—")} />
                  <KV k="Total Roles" v={data.rolesGraph.totals?.roles ?? 0} />
                  <KV k="Total Users" v={data.rolesGraph.totals?.users ?? 0} />
                  <KV k="On-Campus" v={data.rolesGraph.totals?.onCampus ?? 0} />
                  <KV k="Nodes" v={data.rolesGraph.nodes?.length ?? 0} />
                  <KV k="Edges" v={data.rolesGraph.edges?.length ?? 0} />
                </div>
              ) : <EmptyState label="Roles graph unavailable" />}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

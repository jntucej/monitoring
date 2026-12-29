"use client";

/**
 * ServerOverviewCard — server / infrastructure snapshot for the /sysadmin
 * command center. Reads GET /api/sysadmin/services (container + app service
 * health, database latency, ecosystem federation) and GET /api/admin/overview
 * (aggregate counts: users, gates, alerts, backups, reference data).
 *
 * No mock data: every value comes from the back-end. When an endpoint is
 * unreachable the card shows an explicit "unavailable" state.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Server,
  Database,
  Activity,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface Container {
  name?: string;
  status?: string;
  cpu_percent?: number;
  memory_percent?: number;
  restarts?: number;
}

interface ServicesResponse {
  containers?: Container[] | null;
  containersError?: string | null;
  services?: Array<{ name?: string; status?: string }>;
  redis?: { status?: string };
  database?: { status?: string; latencyMs?: number };
  gateways?: Array<{ name?: string; status?: string }>;
  ecosystem?: {
    overall?: "healthy" | "degraded";
    outbox_pending?: number;
    probes?: Array<{ service: string; state: string }>;
  };
  ecosystemError?: string;
  status?: string;
  servicesError?: string;
}

interface OverviewCounts {
  users?: number;
  gates?: number;
  alerts?: number;
  backups?: number;
  departments?: number;
  courses?: number;
  sections?: number;
}

interface OverviewPayload {
  counts?: Record<string, number>;
  alerts?: { critical: number; high: number; medium: number; low: number };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { credentials: "include" });
    const body = await res.json().catch(() => null);
    if (!res.ok) return null;
    return (body?.data ?? body) as T;
  } catch {
    return null;
  }
}

function statusColor(status: string | undefined): string {
  const s = (status ?? "").toLowerCase();
  if (s === "up" || s === "healthy" || s === "active" || s === "running") return "text-emerald-600";
  if (s === "down" || s === "degraded" || s === "failed" || s === "unhealthy") return "text-red-600";
  if (s === "unknown" || s === "unconfigured" || s === "pending") return "text-amber-600";
  return "text-text-muted";
}

export function ServerOverviewCard() {
  const [services, setServices] = useState<ServicesResponse | null>(null);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [svc, ov] = await Promise.all([
      fetchJson<ServicesResponse>("/api/sysadmin/services"),
      fetchJson<OverviewPayload>("/api/admin/overview"),
    ]);
    setServices(svc);
    setOverview(ov);
    if (!svc && !ov) setError("Could not reach monitoring endpoints");
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [load]);

  if (loading && !services) {
    return (
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <div className="flex items-center gap-2">
          <Loader2 className="size-4 animate-spin text-text-muted" />
          <p className="text-sm text-text-muted">Loading server overview…</p>
        </div>
      </div>
    );
  }

  const containers = services?.containers ?? [];
  const dbStatus = services?.database?.status ?? "unknown";
  const dbLatency = services?.database?.latencyMs;
  const ecosystem = services?.ecosystem;
  const counts = overview?.counts ?? {};

  return (
    <div className="rounded-xl border border-border bg-bg-surface p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Server className="size-4 text-action-primary" />
          <h2 className="text-sm font-semibold text-text-primary">Server / Infrastructure</h2>
        </div>
        <button
          type="button"
          onClick={load}
          className="text-xs text-action-primary hover:underline"
        >
          Refresh
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-600">{error}</p>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Database */}
        <div className="rounded-lg border border-border bg-bg-elevated p-3">
          <div className="flex items-center gap-1.5">
            <Database className="size-3.5 text-text-muted" />
            <span className="text-xs text-text-muted">Database</span>
          </div>
          <p className={cn("mt-1 text-sm font-semibold", statusColor(dbStatus))}>
            {dbStatus}
          </p>
          {dbLatency != null && (
            <p className="text-xs text-text-muted">{dbLatency} ms</p>
          )}
        </div>

        {/* Ecosystem */}
        <div className="rounded-lg border border-border bg-bg-elevated p-3">
          <div className="flex items-center gap-1.5">
            <Activity className="size-3.5 text-text-muted" />
            <span className="text-xs text-text-muted">Ecosystem</span>
          </div>
          <p className={cn("mt-1 text-sm font-semibold", statusColor(ecosystem?.overall))}>
            {ecosystem?.overall ?? "unknown"}
          </p>
          {ecosystem?.outbox_pending != null && (
            <p className="text-xs text-text-muted">{ecosystem.outbox_pending} outbox pending</p>
          )}
        </div>

        {/* Containers */}
        <div className="rounded-lg border border-border bg-bg-elevated p-3">
          <div className="flex items-center gap-1.5">
            <Server className="size-3.5 text-text-muted" />
            <span className="text-xs text-text-muted">Containers</span>
          </div>
          <p className="mt-1 text-sm font-semibold text-text-primary">
            {containers.length > 0 ? containers.length : "—"}
          </p>
          <p className="text-xs text-text-muted">
            {containers.filter((c) => (c.status ?? "").toLowerCase() === "running").length} running
          </p>
        </div>

        {/* Alerts */}
        <div className="rounded-lg border border-border bg-bg-elevated p-3">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 text-text-muted" />
            <span className="text-xs text-text-muted">Open alerts</span>
          </div>
          <p className="mt-1 text-sm font-semibold text-text-primary">
            {overview?.alerts
              ? overview.alerts.critical + overview.alerts.high + overview.alerts.medium + overview.alerts.low
              : "—"}
          </p>
          <p className="text-xs text-text-muted">
            {overview?.alerts?.critical ?? 0} critical
          </p>
        </div>
      </div>

      {/* Containers list */}
      {containers.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-text-secondary">Containers</p>
          {containers.map((c, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className={cn("size-1.5 rounded-full", statusColor(c.status))} />
              <span className="text-text-primary truncate flex-1">{c.name ?? `container-${i}`}</span>
              {c.cpu_percent != null && (
                <span className="text-text-muted">{c.cpu_percent.toFixed(1)}% CPU</span>
              )}
              {c.memory_percent != null && (
                <span className="text-text-muted">{c.memory_percent.toFixed(1)}% RAM</span>
              )}
              {c.restarts != null && c.restarts > 0 && (
                <span className="text-amber-600">{c.restarts} restarts</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Aggregate counts */}
      <div className="flex flex-wrap gap-2 text-xs text-text-muted">
        {counts.users != null && <span>{counts.users} users</span>}
        {counts.gates != null && <span>{counts.gates} gates</span>}
        {counts.backups != null && <span>{counts.backups} backups</span>}
        {counts.departments != null && <span>{counts.departments} departments</span>}
      </div>

      <div className="flex gap-2 text-xs">
        <Link href="/sysadmin/health" className="text-action-primary hover:underline inline-flex items-center gap-1">
          Health dashboard <ExternalLink className="size-3" />
        </Link>
        <Link href="/sysadmin/infrastructure" className="text-action-primary hover:underline inline-flex items-center gap-1">
          Infrastructure <ExternalLink className="size-3" />
        </Link>
      </div>
    </div>
  );
}

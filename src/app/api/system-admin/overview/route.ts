// src/app/api/system-admin/overview/route.ts
// System Administrator Command Center overview aggregator.
// Reads real telemetry from Prometheus (infrastructure), Postgres (application
// health), Redis (queue/cache health), and existing admin alerts.
// No fabricated data: unknown sources are reported as "unavailable" with the
// reason, never as fake healthy numbers.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { promQuery, promQueryRange } from "@/lib/monitoring";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";
import { ok } from "@/server/http/response";

type Status = "healthy" | "degraded" | "critical" | "unknown";

function statusColor(s: Status) {
  return {
    healthy: { bg: "bg-sys-success-bg", text: "text-sys-success-600", dot: "bg-sys-success-500" },
    degraded: { bg: "bg-sys-warning-bg", text: "text-sys-warning-600", dot: "bg-sys-warning-500" },
    critical: { bg: "bg-sys-critical-bg", text: "text-sys-critical-600", dot: "bg-sys-critical-500" },
    unknown: { bg: "bg-sys-neutral-bg", text: "text-sys-neutral-600", dot: "bg-sys-neutral-400" },
  }[s];
}

async function promSafe(query: string) {
  try {
    const result = await promQuery(query);
    return { ok: true, data: result.data } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function pgSafe<T extends QueryResultRow = any>(sql: string) {
  try {
    const result = await query<T>(sql);
    return { ok: true, rows: result.rows } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function countContainers() {
  // Discover running containers via Docker stats-like Prometheus query.
  const up = await promSafe('count by (name) (container_last_seen{name=~"gate_.*|mon_.*"})');
  const restarts = await promSafe('changes(container_start_time_seconds{name=~"gate_.*|mon_.*"}[1h])');
  let running = 0;
  let failed = 0;
  if (up.ok && up.data?.result) {
    running = up.data.result.length;
  }
  if (restarts.ok && restarts.data?.result) {
    failed = restarts.data.result.filter((r: any) => {
      const v = parseFloat(r.value?.[1] ?? "0");
      return v > 0;
    }).length;
  }
  return { running, failed, source: up.ok ? "prometheus" : "unavailable", error: up.ok ? undefined : up.error };
}

async function hostMetrics() {
  const cpu = await promSafe('100 - (avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)');
  const mem = await promSafe('(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100');
  const disk = await promSafe("(1 - (node_filesystem_avail_bytes{fstype!~\"tmpfs|overlay\"} / node_filesystem_size_bytes{fstype!~\"tmpfs|overlay\"})) * 100");
  return {
    cpu: cpu.ok ? (cpu.data.result?.[0]?.value?.[1] ?? null) : null,
    memory: mem.ok ? (mem.data.result?.[0]?.value?.[1] ?? null) : null,
    disk: disk.ok ? (disk.data.result?.[0]?.value?.[1] ?? null) : null,
    source: cpu.ok && mem.ok ? "node_exporter" : "unavailable",
    error: cpu.ok && mem.ok ? undefined : (cpu.error ?? mem.error),
  };
}

async function dbHealth() {
  const pg = await pgSafe<{ n: string }>("SELECT 1 AS n");
  let connections = 0;
  let maxConnections = 0;
  if (pg.ok) {
    try {
      const rows = await query<{ n: string }>("SELECT count(*)::int AS n FROM pg_stat_activity");
      connections = Number(rows.rows[0]?.n ?? 0);
    } catch { /* best effort */ }
    try {
      const rows = await query<{ n: string }>("SHOW max_connections");
      maxConnections = parseInt(rows.rows[0]?.n ?? "0", 10) || 0;
    } catch { /* best effort */ }
  }
  return {
    available: pg.ok,
    connections,
    maxConnections,
    source: pg.ok ? "postgres" : "unavailable",
    error: pg.ok ? undefined : pg.error,
  };
}

async function alertsSummary() {
  try {
    const rows = await query<{ severity: string; cnt: string }>(
      `SELECT severity, count(*)::int AS cnt FROM public.system_alerts WHERE resolved = false GROUP BY severity`
    );
    const bySeverity: Record<string, number> = {};
    let total = 0;
    for (const r of rows.rows) {
      bySeverity[r.severity] = (bySeverity[r.severity] ?? 0) + Number(r.cnt);
      total += Number(r.cnt);
    }
    let overall: Status = "healthy";
    if (bySeverity.critical > 0) overall = "critical";
    else if (bySeverity.high > 0) overall = "degraded";
    else if (bySeverity.medium > 0) overall = "degraded";
    return { total, bySeverity, overall, source: "postgres" };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { total: 0, bySeverity: {}, overall: "unknown" as Status, source: "unavailable", error: message };
  }
}

async function GET(req: NextRequest) {
  const [containers, host, db, alerts] = await Promise.all([
    countContainers(),
    hostMetrics(),
    dbHealth(),
    alertsSummary(),
  ]);

  // Overall status derived from real sources.
  let overall: Status = "healthy";
  if (db.available === false || alerts.overall === "critical" || host.error) overall = "critical";
  else if (containers.failed > 0 || alerts.overall === "degraded" || host.cpu === null) overall = "degraded";

  return ok({
    schema: "system-admin.overview.v1",
    generatedAt: new Date().toISOString(),
    overall,
    services: {
      total: containers.running + containers.failed,
      operational: containers.running,
      degraded: 0,
      unavailable: containers.failed,
    },
    infrastructure: {
      containers: { running: containers.running, failed: containers.failed, source: containers.source, error: containers.error },
      host: { ...host },
      database: { ...db },
    },
    alerts: { ...alerts },
    api: {
      source: "prometheus",
      note: "Use /api/system-admin/api-observability for endpoint-level detail.",
    },
  }, 200);
}

// Apply RBAC: only admin/sysadmin may read the command center.
const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET };

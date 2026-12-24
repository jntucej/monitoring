// src/app/api/system-admin/database/route.ts
// PostgreSQL operations dashboard data. Reads real metrics from pg_stat_activity,
// pg_stat_database, and pg_stat_statements where available and authorized.
// Never enables extensions or changes PostgreSQL config requiring a restart.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";

async function pgSafe<T extends QueryResultRow = any>(sql: string) {
  try {
    const result = await query<T>(sql);
    return { ok: true, rows: result.rows } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function GET(req: NextRequest) {
  const [conn, activity, dbSize, txn] = await Promise.all([
    pgSafe<{ n: string }>("SELECT count(*)::int AS n FROM pg_stat_activity"),
    pgSafe<{ state: string; n: string }>(
      `SELECT state, count(*)::int AS n FROM pg_stat_activity GROUP BY state`
    ),
    pgSafe<{ size: string }>("SELECT pg_size_pretty(pg_database_size(current_database())) AS size"),
    pgSafe<{ n: string }>(
      `SELECT count(*)::int AS n FROM pg_stat_activity WHERE state = 'active' AND now() - query_start > INTERVAL '5 minutes'`
    ),
  ]);

  let maxConnections = 0;
  const maxRes = await pgSafe<{ max_connections: string }>("SHOW max_connections");
  if (maxRes.ok) maxConnections = parseInt(maxRes.rows[0]?.max_connections ?? "0", 10) || 0;

  const totalConnections = conn.ok ? Number(conn.rows[0]?.n ?? 0) : 0;
  const utilization = maxConnections > 0 ? (totalConnections / maxConnections) * 100 : 0;

  const byState: Record<string, number> = {};
  if (activity.ok) {
    for (const r of activity.rows) byState[r.state] = Number(r.n);
  }

  let longRunning = 0;
  if (txn.ok) longRunning = Number(txn.rows[0]?.n ?? 0);

  return NextResponse.json({
    schema: "system-admin.database.v1",
    generatedAt: new Date().toISOString(),
    available: conn.ok,
    source: conn.ok ? "postgres" : "unavailable",
    error: conn.ok ? undefined : conn.error,
    connections: {
      current: totalConnections,
      max: maxConnections,
      utilization: Number.isFinite(utilization) ? Math.round(utilization * 10) / 10 : 0,
      byState,
      longRunningTransactions: longRunning,
    },
    size: dbSize.ok ? dbSize.rows[0]?.size : "unknown",
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET };

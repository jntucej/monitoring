import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { RATE_LIMITS } from "@/config/app-constants";
import type { RateLimitConfig } from "@/lib/rate-limit";
import { query } from "@/lib/postgres";

/**
 * GET /api/admin/audit/stats — aggregated audit analytics.
 *
 * Powers the Audit mission infographics:
 *   - byAction:      top N actions by count
 *   - byActorRole:   count grouped by user_role
 *   - byDay:         events per day (last `days`), for the activity sparkline
 *   - byHour:        events per hour-of-day (0-23), for the activity clock
 *   - logins:        LOGIN_SUCCESS / LOGIN_FAILED counts
 *   - activeActors:  distinct actors in the window
 *   - lastEventAt:   most recent event timestamp
 *
 * Honors the `from` / `to` ISO timestamp query params (24h / 7d / 30d presets)
 * and `days` (default 14) for the byDay window.
 */

export interface AuditStats {
  total: number;
  byAction: { action: string; count: number }[];
  byActorRole: { role: string; count: number }[];
  byDay: { day: string; count: number }[];
  byHour: { hour: number; count: number }[];
  logins: { success: number; failed: number };
  activeActors: number;
  lastEventAt: string | null;
}

async function handleGet(req: NextRequest): Promise<NextResponse> {
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from") || undefined;
  const to = sp.get("to") || undefined;
  const days = Math.min(90, Math.max(1, parseInt(sp.get("days") || "14", 10) || 14));
  const topActions = Math.min(12, Math.max(3, parseInt(sp.get("top") || "8", 10) || 8));

  const where: string[] = ["1=1"];
  const params: any[] = [];
  if (from) { params.push(from); where.push(`timestamp >= $${params.length}`); }
  if (to)   { params.push(to);   where.push(`timestamp <= $${params.length}`); }
  const whereSql = where.join(" AND ");
  const base = `FROM public.audit_logs WHERE ${whereSql}`;

  const totalRow = await query<{ n: number }>(
    `SELECT count(*)::int AS n ${base}`, params,
  );
  const total = totalRow.rows[0]?.n ?? 0;

  const byActionRes = await query<{ action: string; n: number }>(
    `SELECT action, count(*)::int AS n ${base}
       GROUP BY action ORDER BY n DESC, action ASC LIMIT $${params.length + 1}`,
    [...params, topActions],
  );

  const byRoleRes = await query<{ role: string; n: number }>(
    `SELECT COALESCE(NULLIF(user_role,''),'system') AS role, count(*)::int AS n ${base}
       GROUP BY role ORDER BY n DESC`,
    params,
  );

  // byDay window: last `days` days anchored to `to` (or now).
  const byDayRes = await query<{ d: string; n: number }>(
    `SELECT to_char(date_trunc('day', timestamp), 'YYYY-MM-DD') AS d, count(*)::int AS n ${base}
       AND timestamp >= ($${params.length + 1})::timestamptz - ($${params.length + 2})::int * INTERVAL '1 day'
       GROUP BY 1 ORDER BY 1 ASC`,
    [...params, to || new Date().toISOString(), days],
  );

  const byHourRes = await query<{ h: number; n: number }>(
    `SELECT extract(hour FROM timestamp AT TIME ZONE 'UTC')::int AS h, count(*)::int AS n
       ${base} AND timestamp IS NOT NULL GROUP BY h ORDER BY h ASC`,
    params,
  );

  const loginRes = await query<{ action: string; n: number }>(
    `SELECT action, count(*)::int AS n ${base}
       AND action IN ('LOGIN_SUCCESS','LOGIN_FAILED') GROUP BY action`,
    params,
  );

  const actorRes = await query<{ n: number }>(
    `SELECT count(DISTINCT user_id)::int AS n ${base} AND user_id IS NOT NULL`,
    params,
  );

  const lastRes = await query<{ ts: string }>(
    `SELECT max(timestamp) AS ts ${base}`,
    params,
  );

  const byAction = byActionRes.rows.map((r) => ({ action: r.action, count: r.n }));
  const byActorRole = byRoleRes.rows.map((r) => ({ role: r.role, count: r.n }));
  const byDay = byDayRes.rows.map((r) => ({ day: r.d, count: r.n }));
  const byHour = byHourRes.rows.map((r) => ({ hour: r.h, count: r.n }));
  const logins = {
    success: loginRes.rows.find((r) => r.action === "LOGIN_SUCCESS")?.n ?? 0,
    failed: loginRes.rows.find((r) => r.action === "LOGIN_FAILED")?.n ?? 0,
  };

  const data: AuditStats = {
    total,
    byAction,
    byActorRole,
    byDay,
    byHour,
    logins,
    activeActors: actorRes.rows[0]?.n ?? 0,
    lastEventAt: lastRes.rows[0]?.ts ?? null,
  };

  return NextResponse.json({ success: true, data });
}

const readLimit: RateLimitConfig = { ...RATE_LIMITS.read, keyPrefix: "admin_audit_stats" };

export const GET = withApiChain(handleGet, {
  route: "/api/admin/audit/stats",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: readLimit,
});

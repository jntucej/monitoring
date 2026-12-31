import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/monitoring/heartbeats — H0201 terminal uptime and buffer depth.
 * Allowed: ADMIN, SUPERVISOR, SYSADMIN.
 */
async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const allowed = ["admin","supervisor","sysadmin","operator"];
  if (!allowed.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "heartbeat read requires admin|supervisor|sysadmin|operator", 403);
  }
  const r = await query(
    `SELECT device_id, gate_id AS location_id, last_seen_at, offline_buffer_depth, status, updated_at
     FROM public.terminal_heartbeats
     ORDER BY status DESC, last_seen_at DESC`,
  );
  const now = Date.now();
  const thresholdMin = 15; // minutes; catalog-driven in production
  const rows = r.rows.map((t: Record<string, unknown>) => {
    const last = t.last_seen_at ? new Date(t.last_seen_at as string).getTime() : 0;
    const ageMin = Math.floor((now - last) / 60_000);
    const status = t.status as string;
    return {
      ...t,
      status,
      age_minutes: ageMin,
      is_offline: status === "OFFLINE" || ageMin > thresholdMin,
    };
  });
  const summary = {
    online: rows.filter((t) => t.status === "ONLINE").length,
    degraded: rows.filter((t) => t.status === "DEGRADED").length,
    offline: rows.filter((t) => t.is_offline).length,
    total: rows.length,
  };
  return ok({ rows, summary, generated_at: new Date().toISOString() });
}

export const GET = withAuthorization(handleGet, {});

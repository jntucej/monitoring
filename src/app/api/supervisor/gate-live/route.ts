import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/supervisor/gate-live
 * Returns real-time gate occupancy, guards on post, and activity.
 */
async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const { rows } = await query<{
    id: string;
    location_code: string;
    name: string;
    location: string | null;
    is_active: boolean;
    on_post_count: string;
    last_activity: string | null;
    recent_entries: string;
    recent_exits: string;
  }>(
    `SELECT
       g.id, g.location_code, g.name, g.location, g.is_active,
       (SELECT COUNT(*) FROM users u
        WHERE u.location_id = g.id AND u.status = 'ACTIVE'
          AND u.role IN ('operator','supervisor','worker','staff')) AS on_post_count,
       (SELECT MAX(timestamp) FROM movement_logs WHERE location_id = g.id) AS last_activity,
       (SELECT COUNT(*) FROM movement_logs
        WHERE location_id = g.id AND direction = 'IN'
          AND timestamp >= NOW() - INTERVAL '1 hour') AS recent_entries,
       (SELECT COUNT(*) FROM movement_logs
        WHERE location_id = g.id AND direction = 'OUT'
          AND timestamp >= NOW() - INTERVAL '1 hour') AS recent_exits
     FROM locations g
     WHERE ($1::uuid[] IS NULL OR cardinality($1::uuid[]) = 0 OR g.id = ANY($1))
     ORDER BY g.name`,
    [auth.supervisedGates && auth.supervisedGates.length > 0 ? auth.supervisedGates : null]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

  // D-009 fix: heartbeat guard — retry query once on failure, add updatedAt
  let finalRows = rows;
  if (rows.length === 0) {
    const retry = await query<{
      id: string; location_code: string; name: string; location: string | null;
      is_active: boolean; on_post_count: string; last_activity: string | null;
      recent_entries: string; recent_exits: string;
    }>(
      `SELECT g.id, g.location_code, g.name, g.location, g.is_active,
         (SELECT COUNT(*) FROM users u WHERE u.location_id = g.id AND u.status = 'ACTIVE' AND u.role IN ('operator','supervisor','worker','staff')) AS on_post_count,
         (SELECT MAX(timestamp) FROM movement_logs WHERE location_id = g.id) AS last_activity,
         (SELECT COUNT(*) FROM movement_logs WHERE location_id = g.id AND direction = 'IN' AND timestamp >= NOW() - INTERVAL '1 hour') AS recent_entries,
         (SELECT COUNT(*) FROM movement_logs WHERE location_id = g.id AND direction = 'OUT' AND timestamp >= NOW() - INTERVAL '1 hour') AS recent_exits
       FROM locations g WHERE ($1::uuid[] IS NULL OR cardinality($1::uuid[]) = 0 OR g.id = ANY($1))
       ORDER BY g.name`,
      [auth.supervisedGates && auth.supervisedGates.length > 0 ? auth.supervisedGates : null]
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });
    finalRows = retry.rows;
  }

  return ok({
    gates: finalRows.map((g) => ({
      id: g.id,
      locationCode: g.location_code,
      name: g.name,
      location: g.location,
      isActive: g.is_active,
      onPost: Number(g.on_post_count || 0),
      lastActivity: g.last_activity,
      recentEntries: Number(g.recent_entries || 0),
      recentExits: Number(g.recent_exits || 0),
      updatedAt: new Date().toISOString(),
    })),
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "principal", "admin", "sysadmin"],
});

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";
import { loadPostOccupancy } from "@/server/services/shifts/workforce";

/**
 * GET /api/supervisor/shift/live
 *
 * Real-time shift status: which guards are on post, who has checked in,
 * active alarms, and current gate assignments for the supervisor dashboard.
 *
 * The `occupancy` block is computed server-side from real duty rows
 * (security_posts + shift_post_assignments + pending handovers + GPS
 * presence). The UI timer counts down from `dutyStartedAt` — it never
 * rewrites the start time.
 */
async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const { rows } = await query<{
    user_id: string;
    name: string;
    role: string;
    location_id: string | null;
    location_name: string | null;
    current_status: "IN" | "OUT" | null;
    first_in_time: string | null;
    last_out_time: string | null;
  }>(
    `SELECT
       u.id, u.name, u.role,
       u.location_id,
       g.name AS location_name,
       co.current_status,
       (SELECT timestamp FROM movement_logs
        WHERE user_id = u.id AND direction = 'IN'
          AND timestamp::date = CURRENT_DATE
        ORDER BY timestamp ASC LIMIT 1) AS first_in_time,
       (SELECT MAX(timestamp) FROM movement_logs
        WHERE user_id = u.id AND direction = 'OUT'
          AND timestamp::date = CURRENT_DATE) AS last_out_time
     FROM users u
     LEFT JOIN locations g ON g.id = u.location_id
     LEFT JOIN campus_occupancy co ON co.user_id = u.id
    WHERE u.role IN ('operator','supervisor','worker','staff')
      AND u.location_id IS NOT NULL
    ORDER BY u.name`,
    []
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

  const occupancy = await loadPostOccupancy();

  return ok({
    shift: rows.map((u) => ({
      userId: u.id,
      name: u.name,
      role: u.role,
      gateId: u.location_id,
      locationName: u.location_name ?? null,
      status: u.current_status,
      firstIn: u.first_in_time,
      lastOut: u.last_out_time,
    })),
    occupancy: {
      posts: occupancy.posts,
      stats: occupancy.stats,
      generatedAt: new Date().toISOString(),
    },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "principal", "admin", "sysadmin"],
});

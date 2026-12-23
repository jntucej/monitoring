import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/supervisor/team/shifts
 *
 * Returns every worker/security/staff member the supervisor oversees,
 * with their current status, gate assignment, and first/last-in times.
 */
async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const staffRoles = ["staff", "worker", "operator", "supervisor"];
  const params: unknown[] = [staffRoles];
  let whereGate = "";

  const { rows } = await query<{
    user_id: string;
    name: string;
    role: string;
    category: string | null;
    designation: string | null;
    location_id: string | null;
    location_name: string | null;
    current_status: "IN" | "OUT" | null;
    first_in_time: string | null;
    last_out_time: string | null;
  }>(
    `SELECT
       u.id, u.name, u.role,
       ed.staff_category,
       ed.designation,
       COALESCE(co.last_location_id, u.location_id) AS location_id,
       g.name AS location_name,
       co.current_status,
       (SELECT timestamp FROM movement_logs
        WHERE user_id = u.id AND direction = 'IN' AND timestamp::date = CURRENT_DATE ORDER BY timestamp ASC LIMIT 1) AS first_in_time,
       (SELECT MAX(timestamp) FROM movement_logs
        WHERE user_id = u.id AND direction = 'OUT' AND timestamp::date = CURRENT_DATE ORDER BY timestamp DESC LIMIT 1) AS last_out_time
     FROM users u
     LEFT JOIN campus_occupancy co ON co.user_id = u.id
     LEFT JOIN locations g ON g.id = COALESCE(co.last_location_id, u.location_id)
     WHERE u.role IN ('operator','supervisor','worker','staff')
     ORDER BY u.name`,
    []
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

  return ok({
    workers: rows.map((u) => ({
      userId: u.id,
      name: u.name,
      role: u.role,
      category: u.staff_category ?? null,
      designation: u.designation ?? null,
      gateId: u.location_id ?? null,
      locationName: u.location_name ?? null,
      status: u.current_status ?? null,
      firstIn: u.first_in_time ?? null,
      lastOut: u.last_out_time ?? null,
    })),
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "principal", "admin", "sysadmin"],
});

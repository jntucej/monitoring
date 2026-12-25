import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/supervisor/shift/history
 *
 * Returns historical shift data for the supervisor: who worked when, which gates,
 * attendance records, and shift handover details.
 */
async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const { rows } = await query<{
    user_id: string;
    name: string;
    role: string;
    location_id: string | null;
    location_name: string | null;
    date: string;
    status: "IN" | "OUT" | "OFF" | null;
    shift_start: string | null;
    shift_end: string | null;
  }>(
    `SELECT
       u.id, u.name, u.role,
       u.location_id,
       g.name AS location_name,
       DATE(m.timestamp) AS date,
       (SELECT status FROM movement_logs ml 
        WHERE ml.user_id = u.id 
          AND ml.timestamp::date = DATE(m.timestamp)
          AND ml.direction = 'IN'
          AND ml.timestamp >= CURRENT_TIMESTAMP - INTERVAL '7 days'
         LIMIT 1) AS status,
       (SELECT MIN(m.timestamp) FROM movement_logs m 
        WHERE m.user_id = u.id AND m.direction = 'IN' 
          AND DATE(m.timestamp) = DATE(CURRENT_DATE)) AS shift_start,
       (SELECT MAX(m.timestamp) FROM movement_logs m 
        WHERE m.user_id = u.id AND m.direction = 'OUT' 
          AND DATE(m.timestamp) = DATE(CURRENT_DATE)) AS shift_end
     FROM users u
     JOIN locations g ON g.id = u.location_id
     JOIN movement_logs m ON m.user_id = u.id
    WHERE u.role IN ('operator','supervisor','worker','staff')
      AND u.location_id IS NOT NULL
    GROUP BY u.id, u.name, u.role, u.location_id, g.name, co.current_status
     ORDER BY u.name, date DESC`,
    []
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

  return ok({
    history: rows.map((u) => ({
      userId: u.id,
      name: u.name,
      role: u.role,
      gateId: u.location_id,
      locationName: u.location_name,
      date: u.date,
      status: u.status,
      shiftStart: u.shift_start,
      shiftEnd: u.shift_end,
    })),
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "principal", "admin", "sysadmin"],
});

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

/**
 * GET /api/supervisor/team/workers
 *
 * Returns every worker/security/staff member the supervisor oversees.
 */
async function handleGet(_req: NextRequest) {
  const { rows } = await query<{
    id: string;
    name: string;
    role: string;
    unique_id: string | null;
    location_id: string | null;
    location_name: string | null;
    current_status: "IN" | "OUT" | null;
  }>(
    `SELECT
       u.id, u.name, u.role, u.unique_id, u.location_id,
       g.name AS location_name,
       co.current_status
     FROM users u
     LEFT JOIN locations g ON g.id = u.location_id
     LEFT JOIN campus_occupancy co ON co.user_id = u.id
    WHERE u.role IN ('worker','staff','operator')
    ORDER BY u.name`,
    []
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

  return ok({
    workers: rows.map((u) => ({
      userId: u.id,
      name: u.name,
      role: u.role,
      uniqueId: u.unique_id ?? null,
      gateId: u.location_id ?? null,
      locationName: u.location_name ?? null,
      status: u.current_status ?? null,
    })),
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "principal", "admin", "sysadmin"],
});

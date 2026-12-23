import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

/**
 * GET /api/supervisor/team/posts
 *
 * Returns guard posts / duty posts assigned to gates.
 */
async function handleGet(_req: NextRequest) {
  const { rows } = await query<{
    id: string;
    title: string;
    location_id: string | null;
    location_name: string | null;
    assigned_user_id: string | null;
    assigned_name: string | null;
    status: string;
  }>(
    `SELECT
       gp.id,
       gp.title,
       gp.location_id,
       g.name AS location_name,
       gp.assigned_user_id,
       u.name AS assigned_name,
       gp.status
     FROM guard_posts gp
     LEFT JOIN locations g ON g.id = gp.location_id
     LEFT JOIN users u ON u.id = gp.assigned_user_id
    ORDER BY gp.title`,
    []
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

  return ok({
    posts: rows.map((p) => ({
      id: p.id,
      title: p.title,
      gateId: p.location_id ?? null,
      locationName: p.location_name ?? null,
      assignedUserId: p.assigned_user_id ?? null,
      assignedName: p.assigned_name ?? null,
      status: p.status,
    })),
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "principal", "admin", "sysadmin"],
});

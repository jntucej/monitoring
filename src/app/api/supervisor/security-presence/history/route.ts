import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";

async function handleGet() {
  const { rows } = await query(
    `SELECT r.id, r.requester_id, u.name AS requester_name, NULL::text AS roll_number, r.latitude, r.longitude,
            r.radius_m, r.assigned_guard_id, g.name AS assigned_guard_name, r.status, r.created_at, r.resolved_at
       FROM public.security_presence_requests r
       LEFT JOIN public.users u ON u.id = r.requester_id
       LEFT JOIN public.users g ON g.id = r.assigned_guard_id
      ORDER BY r.created_at DESC`
  );
  return ok({ requests: rows });
}

export const GET = withAuthorization(handleGet, { requiredRole: ["supervisor", "admin", "sysadmin"] });

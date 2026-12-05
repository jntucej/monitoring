import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";

async function handleGet() {
  const { rows: guards } = await query(
    `SELECT u.id, u.name, s.latitude, s.longitude, s.accuracy_m, s.updated_at,
            CASE WHEN s.updated_at > NOW() - INTERVAL '5 minutes' THEN 'online' ELSE 'stale' END AS status
       FROM public.users u
       LEFT JOIN public.security_guard_locations s ON s.user_id = u.id
      WHERE u.role = 'operator' AND u.status = 'ACTIVE'
      ORDER BY s.updated_at DESC NULLS LAST`
  );

  const { rows: requests } = await query(
    `SELECT r.id, r.requester_id, u.name AS requester_name, r.latitude, r.longitude,
            r.radius_m, r.assigned_guard_id, g.name AS assigned_guard_name, r.status, r.created_at
       FROM public.security_presence_requests r
       LEFT JOIN public.users u ON u.id = r.requester_id
       LEFT JOIN public.users g ON g.id = r.assigned_guard_id
      WHERE r.created_at > NOW() - INTERVAL '24 hours'
      ORDER BY r.created_at DESC`
  );

  return ok({ guards, requests });
}

export const GET = withAuthorization(handleGet, { requiredRole: ["supervisor", "admin", "sysadmin"] });

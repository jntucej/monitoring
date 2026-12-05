import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";

async function handleGet() {
  const { rows } = await query(
    `SELECT a.id, a.action, a.details, a.created_at,
            p.code AS post_code, u.name AS actor_name
       FROM public.guard_post_audit a
       LEFT JOIN public.guard_posts p ON p.id = a.post_id
       LEFT JOIN public.users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC
      LIMIT 100`
  );
  return ok({ audit: rows });
}

export const GET = withAuthorization(handleGet, { requiredRole: ["supervisor", "admin", "sysadmin"] });

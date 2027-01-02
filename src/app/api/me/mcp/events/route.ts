import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handler(req: NextRequest, ctx: { auth: import("@/lib/authContext").AuthContext }) {
  const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") ?? "50") || 50, 200);
  const { rows } = await query<{
    id: string;
    event_type: string;
    severity: string;
    client_id: string | null;
    description: string;
    created_at: string;
  }>(
    `SELECT id::text AS id, event_type, severity, client_id, description, created_at::text AS created_at
       FROM public.external_mcp_security_events
      WHERE owner_id = $1::uuid
      ORDER BY created_at DESC
      LIMIT $2`,
    [ctx.auth.userId, limit],
  );
  return ok({ events: rows });
}

export const GET = withAuthorization(handler);
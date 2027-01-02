import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handler(req: NextRequest, ctx: { auth: import("@/lib/authContext").AuthContext }) {
  const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") ?? "50") || 50, 200);
  const { rows } = await query<{
    id: string;
    timestamp: string;
    event_type: string;
    client_id: string | null;
    tool: string | null;
    authorization: string;
    reason: string | null;
    correlation_id: string;
  }>(
    `SELECT id::text AS id, timestamp::text AS timestamp, event_type, client_id, tool,
            authorization, reason, correlation_id
       FROM public.external_mcp_audit
      WHERE user_id = $1
      ORDER BY timestamp DESC
      LIMIT $2`,
    [ctx.auth.userId, limit],
  );
  return ok({ usage: rows });
}

export const GET = withAuthorization(handler);
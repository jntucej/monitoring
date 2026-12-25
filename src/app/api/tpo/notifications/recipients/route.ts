import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const campaignId = req.nextUrl.searchParams.get("campaign_id");
  if (!campaignId) return new Response(JSON.stringify({ success: false, error: "VALIDATION_ERROR", message: "campaign_id required" }), { status: 400 });
  const { rows } = await query(
    `SELECT id, campaign_id, student_id, status, channel, attempts, last_error, sent_at, delivered_at, created_at::text
       FROM public.tpo_notification_recipients WHERE campaign_id = $1 ORDER BY created_at DESC`,
    [campaignId]
  );
  return ok({ recipients: rows, count: rows.length });
}

export const GET = withApiChain(implGet, { route: "/api/tpo/notifications/recipients", auth: "user", requiredRole: ["tpo", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-notif-recip", maxRequests: 60, windowMs: 60_000 } });

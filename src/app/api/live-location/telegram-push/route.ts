import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { pushLiveLocationToTelegram } from "@/server/services/live-location-telegram";

/**
 * POST /api/live-location/telegram-push — push a scoped, expiring
 * live-location link to a recipient via the campus Telegram bot.
 *
 * Body:
 *   { recipientUserId?: string, recipientChatId?: number | string,
 *     ttlMinutes?: number }
 *
 * Auth model (all layers enforced server-side):
 *   1. Caller is an authenticated, authorised app user (withAuthorization).
 *   2. Recipient must be a user whose Telegram identity was independently
 *      verified via the enrollment flow (users.telegram_chat_id AND
 *      telegram_verified_at) — an unverified chat id is never pushed to.
 *   3. Explicit chat/group targeting is privileged-roles-only.
 *   4. The embedded link is an HMAC-signed, expiring, role-scoped token, so
 *      the recipient can only see what the caller was allowed to see.
 */
async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext }
) {
  let body: {
    recipientUserId?: string;
    recipientChatId?: number | string;
    ttlMinutes?: number;
  } = {};
  try {
    body = (await req.json()) ?? {};
  } catch {
    // no body is fine
  }

  if (!body.recipientUserId && body.recipientChatId == null) {
    return fail("VALIDATION", "recipientUserId or recipientChatId required", 400);
  }

  const result = await pushLiveLocationToTelegram({
    auth,
    recipientUserId: body.recipientUserId,
    recipientChatId: body.recipientChatId,
    ttlMinutes: body.ttlMinutes,
  });

  if (!result.ok) {
    return fail(result.code, result.code, 400);
  }
  return ok(result);
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: [
    "admin",
    "sysadmin",
    "principal",
    "vice_principal",
    "dean",
    "exam_superintendent",
    "supervisor",
    "hod",
    "deputy_warden",
    "hostel_manager",
    "operator",
    "faculty",
    "staff",
  ],
});

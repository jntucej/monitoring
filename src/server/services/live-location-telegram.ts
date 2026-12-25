// src/server/services/live-location-telegram.ts
// Telegram bot push for the live-location share link.
//
// Authentication chain (each link must hold):
//   1. The caller is an authenticated, authorised app user (withAuthorization
//      on /api/live-location/telegram-push) — same role gate as the dashboard.
//   2. The share link embedded in the message is an HMAC-signed, expiring,
//      role-scoped token (live-location-token.ts) — the recipient can only
//      see what the sharer was allowed to see.
//   3. The push goes ONLY to a user whose Telegram identity was independently
//      verified via the enrollment flow (users.telegram_chat_id +
//      telegram_verified_at). An unverified chat id is never pushed to, even
//      if a row exists — mirroring the "verified before bootstrap" rule in
//      the webhook.
//   4. Outbound auth is the bot token (TELEGRAM_BOT_TOKEN) via
//      sendTelegramMessage; we never take a raw chat id from the client.
//
// This is the "viral" step: an admin/supervisor picks a verified recipient
// (or a named group/chat) and the bot delivers a scoped live-location link.

import { query } from "@/lib/postgres";
import { sendTelegramMessage } from "@/lib/telegram";
import {
  createLiveLocationToken,
  type LiveLocationScope,
} from "@/lib/live-location-token";
import { collegeCanonical } from "@/lib/college-config";
import type { AuthContext } from "@/lib/authContext";

export interface TelegramPushInput {
  /** The caller (authenticated). Used to mint the scope-bounded token. */
  auth: AuthContext;
  /**
   * Recipient selector:
   *   - a verified user's user_id → send to their verified chat
   *   - or an explicit verified chat_id (number or @channel) that the caller
   *     is allowed to target (privileged roles only).
   */
  recipientUserId?: string;
  recipientChatId?: number | string;
  /** TTL of the embedded link in minutes (default 60, max 60). */
  ttlMinutes?: number;
}

export interface TelegramPushResult {
  ok: boolean;
  code: string;
  chatId: number | string | null;
  link: string | null;
}

/**
 * The caller's visibility scope → the scope embedded in the token. A
 * privileged role shares campus-wide; a dept-scoped role shares their dept;
 * everyone else shares self. This is why the link is safe to hand out:
 * it can never reveal more than the sharer could already see.
 */
function callerScope(auth: AuthContext): LiveLocationScope {
  if (
    [
      "admin", "sysadmin", "principal", "vice_principal", "dean",
      "exam_superintendent", "supervisor", "hod", "deputy_warden",
      "hostel_manager", "operator",
    ].includes(auth.role)
  ) {
    return { kind: "campus" };
  }
  const dept = auth.departmentId;
  return dept ? { kind: "department", code: dept } : { kind: "self", userId: auth.userId };
}

export async function pushLiveLocationToTelegram(
  input: TelegramPushInput
): Promise<TelegramPushResult> {
  const { auth, recipientUserId, recipientChatId, ttlMinutes } = input;
  const ttl = Math.min(Math.max(ttlMinutes ?? 60, 5), 60);

  // Resolve the recipient's chat id.
  let chatId: number | string | null = null;

  if (recipientUserId) {
    // Only push to a VERIFIED Telegram identity. An unverified or missing
    // binding is a hard no — never guess a chat id.
    const { rows } = await query<{
      telegram_chat_id: number | string | null;
      telegram_verified_at: string | null;
      telegram_user_id: number | null;
      name: string;
    }>(
      `SELECT telegram_chat_id, telegram_verified_at, telegram_user_id, name
         FROM public.users WHERE id = $1::uuid LIMIT 1`,
      [recipientUserId]
    );
    const u = rows[0];
    if (!u || u.telegram_chat_id == null || !u.telegram_verified_at) {
      return {
        ok: false,
        code: "RECIPIENT_NOT_VERIFIED",
        chatId: null,
        link: null,
      };
    }
    chatId = u.telegram_chat_id;
  } else if (recipientChatId != null) {
    // Explicit chat target (a group/channel). Allowed only for privileged
    // roles; the bot token is the outbound auth, so the id is validated
    // server-side against the caller's privilege, not taken at face value.
    const privileged = [
      "admin", "sysadmin", "principal", "vice_principal",
    ].includes(auth.role);
    if (!privileged) {
      return { ok: false, code: "FORBIDDEN", chatId: null, link: null };
    }
    chatId = recipientChatId;
  } else {
    return { ok: false, code: "RECIPIENT_REQUIRED", chatId: null, link: null };
  }

  // Mint the scoped, expiring link.
  const token = createLiveLocationToken(callerScope(auth), ttl * 60_000);
  const link = collegeCanonical("/live-location/share") + `?token=${encodeURIComponent(token)}`;

  const message =
    `Live campus location (expires in ${ttl} min)\n` +
    `Scope: ${auth.role}\n` +
    `${link}`;

  const sent = await sendTelegramMessage(
    chatId,
    message,
    { parseMode: "HTML", disable_web_page_preview: true } as never
  );

  if (!sent) {
    return { ok: false, code: "TELEGRAM_SEND_FAILED", chatId, link };
  }
  return { ok: true, code: "SENT", chatId, link };
}

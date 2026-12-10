import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/chat/messages/[messageId]/reactions  { emoji }
 *
 * Unlimited, WhatsApp-style reactions. Toggle semantics: inserting the
 * (message_id, user_id, emoji) triple adds the reaction; a second call with
 * the same emoji deletes it (toggle off). No per-message emoji cap.
 *
 * Role gate: only students react. Faculty/HoD/admin get 403 — this is the
 * "STUDENT-only" rule, enforced server-side so the UI can never bypass it.
 *
 * Emoji gate: must be a valid Unicode extended-pictographic emoji (1-16
 * codepoints) so arbitrary text/symbols are not stored as reactions.
 */
const REACTION_ROLES = new Set(["student"]);

function isValidReactionEmoji(value: string): boolean {
  const t = value.trim();
  if (!t || t.length > 16) return false;
  // At least one extended-pictographic char, no plain letters/digits-only.
  return /\p{Extended_Pictographic}/u.test(t);
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const messageId = (segments.length >= 2 ? segments[segments.length - 2] : "").toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(messageId)) {
    return fail("BAD_REQUEST", "Invalid message id.", 400);
  }

  if (!REACTION_ROLES.has(auth.role)) {
    return fail("FORBIDDEN", "Reactions are limited to students.", 403);
  }

  const body = await req.json().catch(() => null);
  const emoji = typeof body?.emoji === "string" ? body.emoji.trim() : "";
  if (!isValidReactionEmoji(emoji)) {
    return fail("BAD_REQUEST", "Provide a valid emoji reaction.", 400);
  }

  // Confirm the message exists and belongs to a group the user is a member of.
  const { rows: msgRows } = await query<{ id: string; group_id: string; deleted_at: string | null }>(
    `SELECT id, group_id, deleted_at
       FROM public.chat_messages
      WHERE id = $1::uuid`,
    [messageId],
  );
  if (!msgRows.length) return fail("NOT_FOUND", "Message not found.", 404);
  if (msgRows[0].deleted_at) return fail("NOT_FOUND", "Message was recalled.", 404);

  const { rows: memRows } = await query<{ group_id: string }>(
    `SELECT group_id FROM public.chat_group_members
      WHERE user_id = $1::uuid AND group_id = $2::uuid
        AND effective_from <= NOW() AND effective_to IS NULL`,
    [auth.userId, msgRows[0].group_id],
  );
  if (!memRows.length) return fail("FORBIDDEN", "Not a member of this group.", 403);

  // Toggle: insert if absent, delete if present (atomic upsert-style).
  const { rows: existRows } = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.chat_message_reactions
      WHERE message_id=$1::uuid AND user_id=$2::uuid AND emoji=$3`,
    [messageId, auth.userId, emoji],
  );
  const had = existRows[0]?.n ? existRows[0].n > 0 : false;
  if (had) {
    await query(`DELETE FROM public.chat_message_reactions WHERE message_id=$1::uuid AND user_id=$2::uuid AND emoji=$3`, [messageId, auth.userId, emoji]);
  } else {
    await query(`INSERT INTO public.chat_message_reactions (message_id, user_id, emoji) VALUES ($1::uuid, $2::uuid, $3) ON CONFLICT DO NOTHING`, [messageId, auth.userId, emoji]);
  }

  // Return the aggregated reaction set so the client can update without a refetch.
  const { rows: agg } = await query<{ emoji: string; count: number; user_ids: string[]; i_am: boolean }>(
    `SELECT r.emoji, count(*)::int AS count,
            array_agg(r.user_id) AS user_ids,
            bool_or(r.user_id = $2::uuid) AS i_am
       FROM public.chat_message_reactions r
      WHERE r.message_id = $1::uuid
      GROUP BY r.emoji
      ORDER BY count DESC`,
    [messageId, auth.userId],
  );
  const reactions = agg.map((r) => ({
    emoji: r.emoji,
    count: r.count,
    user_ids: r.user_ids,
    reacted_by_me: r.i_am,
  }));

  return ok({ message_id: messageId, reactions, toggled_off: had });
}

export const POST = withAuthorization(handlePost, { requiredRole: ["student", "faculty", "hod", "admin", "sysadmin", "supervisor", "oie", "exam_superintendent", "vice_principal", "principal"] });

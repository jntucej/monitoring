import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { getAuthHeaders } from "@/lib/utils";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";
export const maxDuration = 3600;

/**
 * GET /api/chat/groups/[groupId]/stream — real-time group chat SSE.
 *
 * Browser EventSource cannot set Authorization, so this route reads the
 * BFF's own cookie/JWT via `withAuthorization` (dev-only, same trust model
 * as the gate stream) and polls the two chat tables on an interval. It is
 * cursor-based: the client sends `?after=<created_at>` and we emit every
 * message/reaction strictly newer than the cursor, plus a `snapshot` on
 * first connect so a reconnecting client reconciles. No data is fabricated
 * — each event mirrors a real row.
 */
const POLL_MS = 2500;

async function resolveGroup(groupIdOrSlug: string, userId: string): Promise<string | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(groupIdOrSlug);
  const { rows } = await query<{ id: string }>(
    `SELECT g.id FROM public.chat_groups g
       JOIN public.chat_group_members m ON m.group_id = g.id
      WHERE ${isUuid ? "g.id = $1::uuid" : "g.slug = $1"}
        AND m.user_id = $2::uuid
        AND m.effective_from <= NOW()
        AND (m.effective_to IS NULL OR m.effective_to > NOW())
      LIMIT 1`,
    [groupIdOrSlug, userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string }[] }; });
  return rows[0]?.id ?? null;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const groupId = decodeURIComponent(segments.length >= 2 ? segments[segments.length - 2] : "");
  const groupIdResolved = await resolveGroup(groupId, auth.userId);
  if (!groupIdResolved) {
    return new Response(JSON.stringify({ error: "Not a member of this group." }), { status: 403 });
  }

  const encoder = new TextEncoder();
  const afterParam = req.nextUrl.searchParams.get("after") ?? "";
  const lastSeen: Record<string, string> = {};
  for (const [k, v] of req.nextUrl.searchParams.entries()) {
    if (k.startsWith("seen.")) lastSeen[k.slice(5)] = v;
  }

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {}
      };

      const cursor = afterParam;

      // Initial snapshot: the two most recent messages + any reactions, so a
      // reconnecting client can reconcile without a full refetch.
      try {
        const { rows: snap } = await query<{ id: string; created_at: string; message_type: string; sender_kind: string; body: string; metadata: Record<string, unknown> }>(
          `SELECT id, created_at, message_type, sender_kind, body, metadata
             FROM public.chat_messages
            WHERE group_id = $1::uuid AND deleted_at IS NULL
            ORDER BY created_at DESC LIMIT 5`,
          [groupIdResolved],
        );
        send("snapshot", { group_id: groupIdResolved, messages: snap, ts: Date.now() });
      } catch {
        send("error", { message: "Failed to load snapshot." });
      }

      let msgCursor = cursor;
      let lastReactionPoll = 0;
      const tick = async () => {
        if (closed) return;
        try {
          const where = msgCursor
            ? `AND created_at > ${JSON.stringify(msgCursor)}::timestamptz`
            : "";
          const { rows: newMsgs } = await query<{ id: string; created_at: string; message_type: string; sender_kind: string; body: string; metadata: Record<string, unknown> }>(
            `SELECT id, created_at, message_type, sender_kind, body, metadata
               FROM public.chat_messages
              WHERE group_id = $1::uuid AND deleted_at IS NULL ${where}
              ORDER BY created_at ASC LIMIT 50`,
            [groupIdResolved],
          );
          for (const m of newMsgs) {
            send("message", m);
            if (!msgCursor || m.created_at > msgCursor) msgCursor = m.created_at;
          }
          // Reactions: cheap poll only when a message just arrived or 4 ticks.
          const now = Date.now();
          if (newMsgs.length > 0 || now - lastReactionPoll > POLL_MS * 2) {
            lastReactionPoll = now;
            const { rows: reac } = await query<{ message_id: string; emoji: string; count: number; reacted_by_me: boolean }>(
              `SELECT message_id, emoji, count(*)::int AS count,
                      bool_or(user_id = $2::uuid) AS reacted_by_me
                 FROM public.chat_message_reactions
                WHERE message_id IN (
                  SELECT id FROM public.chat_messages WHERE group_id = $1::uuid AND created_at > NOW() - INTERVAL '10 minutes'
                )
                GROUP BY message_id, emoji`,
              [groupIdResolved, auth.userId],
            );
            if (reac.length > 0) send("reactions", { items: reac });
          }
        } catch {
          send("error", { message: "Transient stream error; will retry." });
        }
      };

      await tick();
      const interval = setInterval(tick, POLL_MS);
      const ping = setInterval(() => send("heartbeat", { ts: Date.now() }), 15000);
      const stop = () => {
        closed = true;
        clearInterval(interval);
        clearInterval(ping);
        try { controller.close(); } catch {}
      };
      req.signal.addEventListener("abort", stop);
    },
    cancel() {
      try {} catch {}
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});

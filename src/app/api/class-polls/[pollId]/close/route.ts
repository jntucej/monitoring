// src/app/api/class-polls/[pollId]/close/route.ts
// POST — close an open poll (creator only). Sets metadata.poll.status='closed'.
// Once closed, students can no longer vote (vote route returns POLL_CLOSED).
// The final tally still displays; a *normal* poll reveals the per-voter
// breakdown at close time (includeVotes is auto-on for closed normal polls).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { logAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/authContext";

const ALL_ROLES = [
  "student", "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "caretaker", "emo",
  "mess_incharge", "dean", "chief_warden", "controller_examinations",
] as const;

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const parts = new URL(req.url).pathname.split("/");
  const pollId = parts[parts.length - 2];

  const { rows: pollRows } = await query<{
    id: string;
    sender_id: string | null;
    metadata: Record<string, unknown>;
  }>(
    `SELECT id, sender_id, metadata FROM public.chat_messages
      WHERE id = $1::uuid AND message_type = 'poll' LIMIT 1`,
    [pollId],
  );
  if (pollRows.length === 0) return fail("NOT_FOUND", "Poll not found", 404);
  const poll = pollRows[0];

  // Only the creator (or a sysadmin/admin override) may close.
  if (poll.sender_id !== auth.userId && !["admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "Only the poll creator may close it", 403);
  }

  const pollDef = ((poll.metadata ?? {}) as { poll?: Record<string, unknown> }).poll ?? {};
  const status = String(pollDef.status ?? "open");
  if (status === "closed") return fail("ALREADY_CLOSED", "This poll is already closed", 409);

  await query(
    `UPDATE public.chat_messages
        SET metadata = jsonb_set(metadata, '{poll, status}', '"closed"'::jsonb)
      WHERE id = $1::uuid`,
    [pollId],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  await logAuditEvent({
    action: "class_poll.close",
    userId: auth.userId,
    userName: "",
    userRole: auth.role,
    details: { pollId },
  });

  return ok({ pollId, status: "closed" });
}

export const POST = withAuthorization(handlePost, { requiredRole: [...ALL_ROLES] });

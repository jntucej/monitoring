// src/app/api/class-polls/[pollId]/vote/route.ts
// POST { optionIdx, anonymous? } — cast / change a vote on an open poll.
//
// One vote per voter per poll (UNIQUE(poll_message_id, user_id)); a second
// vote upserts (the UNIQUE constraint enforces it, DO UPDATE changes the
// choice). `anonymous` is a per-vote flag: even on a *normal* poll, a voter
// may choose to keep their individual ballot anonymous. An anonymous ballot
// still counts toward the tally (that's the point — "how many members
// voted"), but the voter→option link is not revealed in the overview.
//
// Anonymous ballots: stored in class_poll_anonymous_votes so the overview
// (normal polls) can filter them out of the per-voter breakdown.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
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

  const body = (await req.json().catch(() => null)) as { optionIdx?: number; anonymous?: boolean } ?? {};
  const optionIdx = Number(body.optionIdx);
  const voterAnonymous = Boolean(body.anonymous);

  if (!Number.isInteger(optionIdx) || optionIdx < 0) {
    return fail("VALIDATION_ERROR", "optionIdx must be a non-negative integer", 400);
  }

  // Load the poll + its group; the poll must be open (unless the caller is
  // its creator, who may post-correct a vote on their own poll).
  const { rows: pollRows } = await query<{
    id: string;
    group_id: string;
    metadata: Record<string, unknown>;
    sender_id: string | null;
  }>(
    `SELECT id, group_id, metadata, sender_id FROM public.chat_messages
      WHERE id = $1::uuid AND message_type = 'poll' LIMIT 1`,
    [pollId],
  );
  if (pollRows.length === 0) return fail("NOT_FOUND", "Poll not found", 404);
  const poll = pollRows[0];
  const pollDef = ((poll.metadata ?? {}) as { poll?: Record<string, unknown> }).poll ?? {};
  const options: string[] = (pollDef.options as string[] | undefined) ?? [];
  const status = String(pollDef.status ?? "open");
  const isCreator = poll.sender_id === auth.userId;

  if (status !== "open" && !isCreator) {
    return fail("POLL_CLOSED", "This poll is closed", 409);
  }
  if (optionIdx >= options.length) {
    return fail("VALIDATION_ERROR", "Option index out of range", 400);
  }

  // Must be a member of the poll's group.
  const { rows: memberRows } = await query<{ n: number }>(
    `SELECT 1 AS n FROM public.chat_group_members
      WHERE group_id = $1::uuid AND user_id = $2::uuid
        AND effective_from <= NOW()
        AND (effective_to IS NULL OR effective_to > NOW())`,
    [poll.group_id, auth.userId],
  );
  if (memberRows.length === 0 && !isCreator && !["admin", "sysadmin", "supervisor"].includes(auth.role)) {
    return fail("FORBIDDEN", "Only group members may vote", 403);
  }

  // Upsert the ballot.
  await query(
    `INSERT INTO public.class_poll_votes (poll_message_id, user_id, option_idx, created_at, updated_at)
     VALUES ($1::uuid, $2::uuid, $3, now(), now())
     ON CONFLICT (poll_message_id, user_id)
     DO UPDATE SET option_idx = $3, updated_at = now()`,
    [pollId, auth.userId, optionIdx],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  // Record / clear the per-vote anonymity flag.
  if (voterAnonymous) {
    await query(
      `INSERT INTO public.class_poll_anonymous_votes (poll_message_id, user_id, anonymous)
       VALUES ($1::uuid, $2::uuid, true)
       ON CONFLICT (poll_message_id, user_id)
       DO UPDATE SET anonymous = true`,
      [pollId, auth.userId],
    );
  } else {
    await query(
      `DELETE FROM public.class_poll_anonymous_votes
        WHERE poll_message_id = $1::uuid AND user_id = $2::uuid`,
      [pollId, auth.userId],
    );
  }

  return ok({
    pollId,
    optionIdx,
    voterAnonymous,
    message: voterAnonymous ? "Ballot recorded (anonymous)." : "Vote recorded.",
  });
}

export const POST = withAuthorization(handlePost, { requiredRole: [...ALL_ROLES] });

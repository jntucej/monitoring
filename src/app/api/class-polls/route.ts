// src/app/api/class-polls/route.ts
// Class polls for CRs/ICRs — create, list, close.
// A poll is a chat message (message_type='poll', ref_kind='poll') in the
// class room group; the poll definition lives in metadata.poll.
//
// POST  { question, options[], anonymous?, closesAt?, groupId? } — create.
//   Only active coordinators for the class may create (or faculty/admin
//   may post on a class's behalf; the CR lane is the primary consumer).
// GET   ?groupId=<uuid|slug> — list polls for a class room (students + CR).
//   Anonymous polls: overview = per-option counts + percentages only
//   (who voted what is hidden). Normal polls: per-voter attribution
//   (who posted what) is visible to all class members.
//   ?includeVotes=1 — include the per-voter breakdown on normal polls.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { logAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/authContext";

const ALL_CHAT_ROLES = [
  "student", "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "caretaker", "emo",
  "mess_incharge", "dean", "chief_warden", "controller_examinations",
] as const;

/** Roles that may see the internal per-voter breakdown of an anonymous poll
 *  (who voted what is hidden from students, visible to staff). */
const STAFF_ROLES: readonly string[] = [
  "faculty", "hod", "admin", "sysadmin", "supervisor", "principal",
  "vice_principal", "dean", "exam_superintendent",
];

const POLL_MAX_OPTIONS = 10;
const POLL_MAX_QUESTION = 200;
const POLL_MAX_OPTION = 80;

/** Poll purpose types — the CR picks one when creating. */
export const POLL_TYPES = [
  "class_period_interest",
  "event_interest",
  "general",
] as const;
export type PollType = (typeof POLL_TYPES)[number];

export const POLL_TYPE_LABELS: Record<PollType, string> = {
  class_period_interest: "Class period interest",
  event_interest: "Event interest",
  general: "General",
};

async function resolveGroup(groupIdOrSlug: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(groupIdOrSlug);
  const { rows } = await query<{ id: string; slug: string; class_id: string | null }>(
    `SELECT id, slug, class_id FROM public.chat_groups
      WHERE ${isUuid ? "id = $1::uuid" : "slug = $1"}
      LIMIT 1`,
    [groupIdOrSlug],
  );
  return rows[0] ?? null;
}

async function isActiveCoordinator(userId: string, classId: string | null): Promise<boolean> {
  if (!classId) return false;
  const { rows } = await query<{ n: number }>(
    `SELECT 1 AS n FROM public.student_representatives
      WHERE student_id = $1::uuid AND scope_type = 'class' AND scope_id = $2
        AND status = 'active' AND valid_to >= CURRENT_DATE LIMIT 1`,
    [userId, classId],
  );
  return rows.length > 0;
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;

  const body = (await req.json().catch(() => null)) as {
    question?: string;
    options?: string[];
    anonymous?: boolean;
    closesAt?: string | null;
    groupId?: string;
    type?: string;
  } ?? {};

  const question = (body.question ?? "").trim();
  const rawOpts = Array.isArray(body.options) ? body.options.map((o) => String(o).trim()).filter(Boolean) : [];
  const options = [...new Set(rawOpts)].slice(0, POLL_MAX_OPTIONS);
  const anonymous = Boolean(body.anonymous);
  const closesAt = body.closesAt ? new Date(body.closesAt).toISOString() : null;
  const type: PollType = (POLL_TYPES as readonly string[]).includes(body.type ?? "")
    ? (body.type as PollType)
    : "general";
  if (closesAt && Number.isNaN(Date.parse(closesAt))) {
    return fail("VALIDATION_ERROR", "closesAt must be a valid ISO date", 400);
  }

  if (question.length < 4 || question.length > POLL_MAX_QUESTION) {
    return fail("VALIDATION_ERROR", "Question must be 4–200 chars", 400);
  }
  if (options.length < 2) {
    return fail("VALIDATION_ERROR", "At least two distinct options are required", 400);
  }
  if (options.some((o) => o.length > POLL_MAX_OPTION)) {
    return fail("VALIDATION_ERROR", "Options must be at most 80 chars", 400);
  }

  // Group: explicit groupId, or resolve the creator's active class room.
  let group = body.groupId ? await resolveGroup(body.groupId) : null;
  if (!group) {
    if (body.groupId) return fail("NOT_FOUND", "Group not found", 404);
    // Default to the creator's class room (CRs always have one when
    // appointed via the 20280618000001 seed).
    const { rows } = await query<{ class_id: string }>(
      `SELECT g.class_id FROM public.chat_groups g
         JOIN public.chat_group_members m ON m.group_id = g.id
        WHERE g.slug LIKE 'class-room-%'
          AND m.user_id = $1::uuid
          AND m.effective_from <= NOW()
          AND (m.effective_to IS NULL OR m.effective_to > NOW())
        LIMIT 1`,
      [auth.userId],
    );
    if (rows[0]?.class_id) {
      group = await resolveGroup(rows[0].class_id);
      if (!group) return fail("NOT_FOUND", "No class room found for your class", 404);
    } else {
      return fail("FORBIDDEN", "No class room available — you must be a class member to post a poll", 403);
    }
  }

  // Who may create: active CR/ICR for this class, or faculty/admin.
  const isCoord = await isActiveCoordinator(auth.userId, group.class_id);
  const isStaff = ["faculty", "hod", "admin", "sysadmin", "supervisor", "principal", "vice_principal", "dean"].includes(auth.role);
  if (!isCoord && !isStaff) {
    return fail("FORBIDDEN", "Only class coordinators or faculty may post polls", 403);
  }

  const pollMeta = {
    poll: {
      question,
      options,
      anonymous,
      type,
      status: "open",
      closesAt,
      createdBy: auth.userId,
      createdRole: auth.role,
      createdAt: new Date().toISOString(),
    },
  };

  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.chat_messages
       (group_id, sender_id, sender_kind, message_type, body, ref_kind, metadata)
     VALUES ($1::uuid, $2::uuid, 'user', 'poll', $3, 'poll', $4::jsonb)
     RETURNING id`,
    [
      group.id,
      auth.userId,
      question,
      JSON.stringify(pollMeta),
    ],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  await logAuditEvent({
    action: "class_poll.create",
    userId: auth.userId,
    userName: "",
    userRole: auth.role,
    details: {
      pollId: rows[0].id,
      groupId: group.id,
      question: question.slice(0, 120),
      optionCount: options.length,
      anonymous,
      closesAt,
      type,
      via: isCoord ? "coordinator" : "staff",
    },
  });

  return ok({ pollId: rows[0].id, group: { id: group.id, slug: group.slug, classId: group.class_id } }, 201);
}

interface PollVoteRow {
  option_idx: number;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  roll: string | null;
}

interface VoterRow {
  name: string;
  optionLabel: string;
  roll: string | null;
  anonymousBallot: boolean;
}

async function tallyPoll(
  pollId: string,
  revealVoters: boolean,
  callerId: string,
  /** true = the caller is staff → show the FULL who-voted-what breakdown,
   *  including anonymous ballots (marked). false = caller is a student →
   *  anonymous ballots are hidden from the list. */
  fullReveal: boolean,
): Promise<{
  options: { label: string; index: number; count: number; pct: number }[];
  totalVotes: number;
  voters: VoterRow[] | null;
  myVote: number | null;
}> {
  const { rows: metaRows } = await query<{ metadata: Record<string, unknown> }>(
    `SELECT metadata FROM public.chat_messages WHERE id = $1::uuid`,
    [pollId],
  );
  const poll = (metaRows[0]?.metadata ?? {}) as { poll?: { options?: string[]; status?: string } };
  const opts: string[] = poll.poll?.options ?? [];

  const { rows: counts } = await query<{ option_idx: number; n: number }>(
    `SELECT option_idx, COUNT(*)::int AS n FROM public.class_poll_votes
      WHERE poll_message_id = $1::uuid GROUP BY option_idx ORDER BY option_idx`,
    [pollId],
  );
  const countByOpt = new Map<number, number>();
  for (const c of counts) countByOpt.set(c.option_idx, c.n);
  const totalVotes = [...countByOpt.values()].reduce((a, b) => a + b, 0);

  const { rows: myRows } = await query<{ option_idx: number }>(
    `SELECT option_idx FROM public.class_poll_votes WHERE poll_message_id = $1::uuid AND user_id = $2::uuid LIMIT 1`,
    [pollId, callerId],
  );

  let voters: VoterRow[] | null = null;
  if (revealVoters) {
    // Per-voter breakdown. Staff (fullReveal) sees every ballot, including
    // anonymous ones (flagged). Students see only non-anonymous ballots.
    const { rows: vRows } = await query<
      PollVoteRow & { anon: string | null }
    >(
      `SELECT v.option_idx, v.user_id, u.name AS user_name, u.role AS user_role,
              sd.roll, a.anonymous::text AS anon
         FROM public.class_poll_votes v
         LEFT JOIN public.users u ON u.id = v.user_id
         LEFT JOIN public.student_details sd ON sd.user_id = v.user_id
         LEFT JOIN public.class_poll_anonymous_votes a
           ON a.poll_message_id = v.poll_message_id AND a.user_id = v.user_id AND a.anonymous = true
        WHERE v.poll_message_id = $1::uuid
          AND ($2::boolean OR a.user_id IS NULL)
        ORDER BY v.option_idx, u.name NULLS LAST`,
      [pollId, fullReveal],
    );
    voters = vRows.map((r) => ({
      name: r.user_name ?? "Unknown",
      optionLabel: opts[r.option_idx] ?? `Option ${r.option_idx + 1}`,
      roll: r.roll ?? null,
      anonymousBallot: r.anon === "t",
    }));
  }

  return {
    options: opts.map((label, i) => {
      const n = countByOpt.get(i) ?? 0;
      return {
        label,
        index: i,
        count: n,
        pct: totalVotes === 0 ? 0 : Math.round((n / totalVotes) * 1000) / 10,
      };
    }),
    totalVotes,
    voters,
    myVote: myRows[0]?.option_idx ?? null,
  };
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const url = new URL(req.url);
  const groupId = url.searchParams.get("groupId");
  if (!groupId) return fail("BAD_REQUEST", "groupId (or group slug) is required", 400);

  const group = await resolveGroup(groupId);
  if (!group) return fail("NOT_FOUND", "Group not found", 404);

  // Membership check: only group members may read its polls.
  const { rows: memberRows } = await query<{ n: number }>(
    `SELECT 1 AS n FROM public.chat_group_members
      WHERE group_id = $1::uuid AND user_id = $2::uuid
        AND effective_from <= NOW()
        AND (effective_to IS NULL OR effective_to > NOW())`,
    [group.id, auth.userId],
  );
  if (memberRows.length === 0 && !["admin", "sysadmin", "supervisor", "hod"].includes(auth.role)) {
    return fail("FORBIDDEN", "Not a member of this group", 403);
  }

  const includeVotes = url.searchParams.get("includeVotes") === "1";
  // Staff see the internal who-voted-what on ANY poll (including anonymous
  // ones); students see it only on normal (non-anonymous) polls.
  const isStaff = STAFF_ROLES.includes(auth.role);

  const { rows } = await query<{
    id: string;
    body: string;
    metadata: Record<string, unknown>;
    sender_name: string | null;
    sender_role: string | null;
    created_at: string;
  }>(
    `SELECT cm.id, cm.body, cm.metadata, cm.created_at,
            u.name AS sender_name, u.role AS sender_role
       FROM public.chat_messages cm
       LEFT JOIN public.users u ON u.id = cm.sender_id
      WHERE cm.group_id = $1::uuid
        AND cm.message_type = 'poll'
      ORDER BY cm.created_at DESC
      LIMIT 50`,
    [group.id],
  );

  const polls = [];
  for (const m of rows) {
    const meta = m.metadata ?? {};
    const p = (meta as { poll?: Record<string, unknown> }).poll;
    const pollDef = p ?? {};
    const anonymous = Boolean(pollDef.anonymous);
    const status = String(pollDef.status ?? "open");
    const type = POLL_TYPE_LABELS[(pollDef.type as PollType) ?? "general"] ?? "General";
    // Students: normal polls reveal voters (incl. per-vote-anon-filtered).
    // Anonymous polls: students get counts + percentages only.
    // Staff: always get the full breakdown (anonymous ballots flagged).
    const revealVoters = isStaff || (!anonymous && (includeVotes || status === "closed"));
    const tally = await tallyPoll(m.id, revealVoters, auth.userId, isStaff);
    polls.push({
      id: m.id,
      question: m.body,
      options: tally.options,
      totalVotes: tally.totalVotes,
      anonymous,
      type,
      status,
      closesAt: (pollDef.closesAt as string | null) ?? null,
      createdBy: m.sender_name ?? "Unknown",
      createdRole: m.sender_role ?? null,
      createdAt: m.created_at,
      myVote: tally.myVote,
      voters: revealVoters ? tally.voters : null,
      // True when the caller is staff viewing an anonymous poll — the UI
      // shows the who-list with a "staff view" marker.
      staffView: isStaff && anonymous,
      csv: `/api/class-polls/${m.id}/csv`,
    });
  }

  return ok({
    group: { id: group.id, slug: group.slug, classId: group.class_id },
    isStaffView: isStaff,
    polls,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: [...ALL_CHAT_ROLES] });
export const POST = withAuthorization(handlePost, { requiredRole: [...ALL_CHAT_ROLES] });

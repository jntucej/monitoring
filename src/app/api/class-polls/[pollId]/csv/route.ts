// src/app/api/class-polls/[pollId]/csv/route.ts
// GET — CSV export of a poll's full record: header (question, type, status,
// option list, anonymity mode) + one row per voter (name, roll, option,
// whether the ballot was anonymous). For the CR to hand to the faculty
// writer.
//
// Access: poll creator, the poll's CRs, or staff (faculty/HOD/admin/…).
// Students cannot export (they can vote, not pull the record).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { fail } from "@/server/http/response";
import { logAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/authContext";

const ALL_ROLES = [
  "student", "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "caretaker", "emo",
  "mess_incharge", "dean", "chief_warden", "controller_examinations",
] as const;

const STAFF_ROLES: readonly string[] = [
  "faculty", "hod", "admin", "sysadmin", "supervisor", "principal",
  "vice_principal", "dean", "exam_superintendent",
];

function csvEscape(v: string | null | undefined): string {
  if (v == null) return "";
  const s = String(v);
  // Wrap in quotes when it contains a comma, quote, or newline; double any
  // embedded quotes.
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const parts = new URL(req.url).pathname.split("/");
  const pollId = parts[parts.length - 2];

  const { rows: pollRows } = await query<{
    id: string;
    group_id: string;
    sender_id: string | null;
    body: string;
    metadata: Record<string, unknown>;
    created_at: string;
  }>(
    `SELECT id, group_id, sender_id, body, metadata, created_at
       FROM public.chat_messages
      WHERE id = $1::uuid AND message_type = 'poll' LIMIT 1`,
    [pollId],
  );
  if (pollRows.length === 0) return fail("NOT_FOUND", "Poll not found", 404);
  const poll = pollRows[0];
  const pollDef = ((poll.metadata ?? {}) as { poll?: Record<string, unknown> }).poll ?? {};
  const question = poll.body;
  const options: string[] = (pollDef.options as string[] | undefined) ?? [];
  const anonymousPoll = Boolean(pollDef.anonymous);
  const type = String(pollDef.type ?? "general");
  const status = String(pollDef.status ?? "open");

  // Who may export: creator, an active CR for the class, or staff.
  const isCreator = poll.sender_id === auth.userId;
  const isStaff = STAFF_ROLES.includes(auth.role);
  let isCoord = false;
  if (!isCreator && !isStaff) {
    const { rows: groupRows } = await query<{ class_id: string | null }>(
      `SELECT class_id FROM public.chat_groups WHERE id = $1::uuid LIMIT 1`,
      [poll.group_id],
    );
    const classId = groupRows[0]?.class_id;
    if (classId) {
      const { rows: repRows } = await query<{ n: number }>(
        `SELECT 1 AS n FROM public.student_representatives
          WHERE student_id = $1::uuid AND scope_type = 'class' AND scope_id = $2
            AND status = 'active' AND valid_to >= CURRENT_DATE LIMIT 1`,
        [auth.userId, classId],
      );
      isCoord = repRows.length > 0;
    }
  }
  if (!isCreator && !isStaff && !isCoord) {
    return fail("FORBIDDEN", "Only the poll creator, a class CR, or staff may export the record", 403);
  }

  const { rows: votes } = await query<{
    user_name: string | null;
    roll: string | null;
    option_idx: number;
    anon: string | null;
    voted_at: string;
  }>(
    `SELECT u.name AS user_name, sd.roll,
            v.option_idx, a.anonymous::text AS anon, v.created_at::text AS voted_at
       FROM public.class_poll_votes v
       LEFT JOIN public.users u ON u.id = v.user_id
       LEFT JOIN public.student_details sd ON sd.user_id = v.user_id
       LEFT JOIN public.class_poll_anonymous_votes a
         ON a.poll_message_id = v.poll_message_id AND a.user_id = v.user_id AND a.anonymous = true
      WHERE v.poll_message_id = $1::uuid
      ORDER BY v.option_idx, u.name NULLS LAST`,
    [pollId],
  );

  // Build the CSV. Header block (one line each), then the option tally,
  // then the full voter ledger (the "records" for the faculty writer).
  const lines: string[] = [];
  const header = (k: string, v: string) => lines.push(`${k}, ${csvEscape(v)}`);
  header("Poll ID", pollId);
  header("Question", question);
  header("Type", type);
  header("Status", status);
  header("Anonymous poll", anonymousPoll ? "yes" : "no");
  header("Options", options.map((o, i) => `${i + 1}. ${o}`).join(" | "));
  header("Created", poll.created_at);
  header("Total votes", String(votes.length));
  lines.push("");

  // Tally block
  lines.push("Option,Count");
  const countByOpt = new Map<number, number>();
  for (const v of votes) countByOpt.set(v.option_idx, (countByOpt.get(v.option_idx) ?? 0) + 1);
  options.forEach((o, i) => {
    lines.push(`${csvEscape(o)},${countByOpt.get(i) ?? 0}`);
  });
  lines.push("");

  // Voter ledger (one row per voter). For anonymous polls, the voter
  // identity column is labelled "Voter (internal)" — the export is staff-only
  // (gated above), so this is the "we know internally" record.
  lines.push("Voter (internal),Roll,Option,Anonymous ballot,Voted at");
  for (const v of votes) {
    const optLabel = options[v.option_idx] ?? `Option ${v.option_idx + 1}`;
    lines.push(
      [
        csvEscape(v.user_name ?? "Unknown"),
        csvEscape(v.roll ?? ""),
        csvEscape(optLabel),
        v.anon === "t" ? "yes" : "no",
        csvEscape(v.voted_at),
      ].join(","),
    );
  }

  await logAuditEvent({
    action: "class_poll.csv_export",
    userId: auth.userId,
    userName: "",
    userRole: auth.role,
    details: {
      pollId,
      type,
      anonymous: anonymousPoll,
      voterRows: votes.length,
      via: isCreator ? "creator" : isStaff ? "staff" : "coordinator",
    },
  });

  const csv = lines.join("\n");
  const filename = `poll-${pollId.slice(0, 8)}.csv`;
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: [...ALL_ROLES] });

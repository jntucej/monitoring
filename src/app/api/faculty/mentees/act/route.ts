/**
 * POST /api/faculty/mentees/act — mentor actions (approve/return/append note).
 *
 * Body: { menteeId, action: "APPROVE" | "RETURN" | "NOTE", note? }
 *
 * All actions verify the mentee belongs to this faculty's ACTIVE
 * assignments before touching the DB. Counseling notes append to
 * mentee_counseling_notes (longitudinal).
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { withTransaction } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

interface ActBody {
  menteeId: string;
  action: "APPROVE" | "RETURN" | "NOTE";
  note?: string;
}

async function implPost(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;

  let body: ActBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const { menteeId, action, note } = body;
  if (!menteeId || !["APPROVE", "RETURN", "NOTE"].includes(action)) {
    return fail("MISSING_FIELDS", "menteeId + action (APPROVE|RETURN|NOTE) required", 400);
  }

  // Verify the mentee belongs to this faculty's ACTIVE assignments. The
  // list route (/api/faculty/mentees) does not pin a year, so the action
  // must not either — otherwise a valid assignment from another academic
  // year would pass the list but fail every action.
  const ownership = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM public.mentee_assignments
      WHERE mentor_id = $1 AND mentee_id = $2 AND status = 'ACTIVE'`,
    [auth.userId, menteeId],
  );
  if (Number(ownership.rows[0]?.n ?? 0) === 0) {
    return fail("NOT_ASSIGNED", "Mentee not in your ACTIVE assignments", 403);
  }

  await withTransaction(
    async (client) => {
      if (action === "NOTE") {
        if (!note?.trim()) return;
        await client.query(
          // Schema column is `student_id` (20270205000001_faculty_gatekeeper),
          // not `mentee_id` — the earlier insert always failed at runtime.
          `INSERT INTO public.mentee_counseling_notes (faculty_id, student_id, note)
           VALUES ($1, $2, $3)`,
          [auth.userId, menteeId, note.trim()] as unknown as string[],
        );
      } else if (action === "APPROVE" || action === "RETURN") {
        if (action === "RETURN") {
          await client.query(
            `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
             VALUES ('MENTEE_REG_RETURNED', $1::jsonb, 'PENDING', $2)
             ON CONFLICT (idempotency_key) DO NOTHING`,
            [JSON.stringify({ menteeId, action, by: auth.userId }), `mentee-return-${menteeId}-${Date.now()}`] as unknown as string[],
          );
        }
      }
    },
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  return ok({ menteeId, action });
}

export const POST = withApiChain(implPost, {
  route: "/api/faculty/mentees/act",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty_mentee_act", maxRequests: 60, windowMs: 60_000 },
});

// /api/student/marks/dispute
// POST — a student raises a dispute against a published mark.
//   { markId, reason, evidence? }
//
// Reuses the single `disputes` table (entity_type='marks') so the
// authority bridge and the faculty inbox both surface it. On success a
// `marks.disputed` notification goes to the faculty who entered the mark
// (entered_by), so they can respond via /api/faculty/marks/correct.
//
// The student is also told their dispute was raised (in_app), and the row
// is set OPEN so the CR portal / authority bridge can track it.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { sendNotification } from "@/lib/notification-service";

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const { auth } = ctx;
  const body = (await req.json().catch(() => null)) as {
    markId?: string;
    reason?: string;
    evidence?: string;
  } | null;

  if (!body?.markId || !body?.reason?.trim()) {
    return fail("VALIDATION_ERROR", "markId and reason are required", 400);
  }
  if (body.reason.length > 500) {
    return fail("VALIDATION_ERROR", "reason must be 500 characters or fewer", 400);
  }

  // Load the mark and verify it belongs to this student.
  const mark = await query<{
    id: string;
    student_id: string;
    subject_code: string | null;
    exam_type: string;
    entered_by: string | null;
    status: string;
  }>(
    `SELECT id, student_id, subject_code, exam_type, entered_by, status
       FROM public.marks WHERE id = $1::uuid LIMIT 1`,
    [body.markId],
  );
  const m = mark.rows[0];
  if (!m) return fail("NOT_FOUND", "Mark not found", 404);
  if (m.student_id !== auth.userId) {
    return fail("FORBIDDEN", "This mark does not belong to you", 403);
  }

  // One open dispute per mark (idempotent).
  const dup = await query<{ id: string }>(
    `SELECT id FROM public.disputes
      WHERE user_id = $1::uuid AND entity_type = 'marks' AND entity_id = $2::uuid
        AND status = 'OPEN'
      LIMIT 1`,
    [auth.userId, m.id],
  );
  if (dup.rows.length > 0) {
    return fail("ALREADY_OPEN", "You already have an open dispute on this mark", 409);
  }

  const ins = await query<{ id: string }>(
    `INSERT INTO public.disputes
       (user_id, entity_type, entity_id, reason, evidence, status)
     VALUES ($1, 'marks', $2, $3, $4, 'OPEN')
     RETURNING id`,
    [auth.userId, m.id, body.reason.trim(), body.evidence?.trim() ?? null],
  );
  const disputeId = ins.rows[0]?.id;

  // Notify the faculty who entered the mark.
  if (m.entered_by) {
    await sendNotification(
      "marks.disputed",
      m.entered_by,
      "person",
      { examType: m.exam_type, subjectCode: m.subject_code ?? "", disputeId: disputeId ?? "" },
      ["in_app"],
    );
  }

  return ok({
    disputeId,
    markId: m.id,
    subjectCode: m.subject_code,
    examType: m.exam_type,
    status: "OPEN",
  });
}

export const POST = withRateLimit(
  withAuthorization(implPost, { requiredRole: ["student"] }),
  {
    keyPrefix: "student-marks-dispute",
    maxRequests: 10,
    windowMs: 60_000,
  }
);

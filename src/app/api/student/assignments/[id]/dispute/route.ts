// /api/student/assignments/[id]/dispute
// POST — a student disputes a GRADED assignment mark.
//   { reason, evidence? }
//
// Reuses the single `disputes` table (entity_type='assignment') so the
// faculty inbox + authority bridge both surface it. Notifies the faculty
// who graded the assignment (graded_by). One open dispute per assignment.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { sendNotification } from "@/lib/notification-service";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (auth.role !== "student") return fail("FORBIDDEN", "Student endpoint", 403);
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const assignmentId = decodeURIComponent(segments[segments.length - 2] ?? "");
  if (!assignmentId) return fail("MISSING_PARAM", "assignmentId required", 400);

  const body = (await req.json().catch(() => null)) as { reason?: string; evidence?: string } | null;
  if (!body?.reason?.trim()) return fail("VALIDATION_ERROR", "reason is required", 400);
  if (body.reason.length > 500) return fail("VALIDATION_ERROR", "reason must be 500 chars or fewer", 400);

  // Verify the student has a GRADED submission on this assignment.
  const { rows: sub } = await query<{
    id: string; status: string; marks: number | null; graded_by: string | null;
  }>(
    `SELECT id::text, status, marks, graded_by::text
       FROM public.assignment_submissions
      WHERE assignment_id = $1::uuid AND student_id = $2::uuid LIMIT 1`,
    [assignmentId, auth.userId],
  );
  const s = sub[0];
  if (!s) return fail("NOT_FOUND", "No submission record for you on this assignment", 404);
  if (s.status !== "GRADED") {
    return fail("NOT_GRADABLE", "You can only dispute a graded assignment", 409);
  }

  // One open dispute per assignment (idempotent).
  const dup = await query<{ id: string }>(
    `SELECT id FROM public.disputes
      WHERE user_id = $1::uuid AND entity_type = 'assignment' AND entity_id = $2::uuid
        AND status = 'OPEN' LIMIT 1`,
    [auth.userId, s.id],
  );
  if (dup.rows.length > 0) return fail("ALREADY_OPEN", "You already have an open dispute on this assignment", 409);

  const ins = await query<{ id: string }>(
    `INSERT INTO public.disputes
       (user_id, entity_type, entity_id, reason, evidence, status)
     VALUES ($1, 'assignment', $2, $3, $4, 'OPEN')
     RETURNING id`,
    [auth.userId, s.id, body.reason.trim(), body.evidence?.trim() ?? null],
  );

  // Notify the faculty who graded it.
  if (s.graded_by) {
    await sendNotification(
      "assignment.disputed",
      s.graded_by,
      "person",
      { assignmentId },
    ).catch(() => {});
  }

  return ok({ disputeId: ins.rows[0]?.id, entity: "assignment", entityId: s.id, open: true });
}

export const POST = withApiChain(implPost, {
  route: "/api/student/assignments/[id]/dispute",
  auth: "user",
  csrf: true,
  rateLimit: { keyPrefix: "assignment_dispute", maxRequests: 10, windowMs: 60_000 },
});

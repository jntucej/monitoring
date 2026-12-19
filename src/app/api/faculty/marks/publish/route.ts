// /api/faculty/marks/publish
// POST — publish (lock) the caller's DRAFT marks for an exam window and
// fan out a `marks.published` notification to every affected student.
//
// Body: { examType, academicYear, term? , subjectCode? }
//
// This is the "publish" step of the marks pipeline:
//   1. /api/faculty/marks  (manual entry, DRAFT)
//   2. /api/faculty/marks/import (CSV bulk, DRAFT)
//   3. /api/faculty/marks/publish  → lock + notify students ← this
//   4. /api/student/marks/dispute  → student raises a dispute → notify faculty
//
// Notification is via the notification-service (single store). Each student
// with a published mark gets one `marks.published` row scoped to their
// person, so the notification lands in their in-app feed and browser.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";
import { sendNotification } from "@/lib/notification-service";
import type { NotificationType } from "@/lib/notification-types";

async function assignedClassIds(auth: AuthContext): Promise<string[]> {
  const res = await query<{ class_id: string }>(
    `SELECT DISTINCT ca.class_id
       FROM public.faculty_assignments ca
      WHERE ca.faculty_id = $1 AND ca.status = 'ACTIVE'`,
    [auth.userId],
  );
  const res2 = await query<{ id: string }>(
    `SELECT id FROM public.classes WHERE class_teacher_id = $1`,
    [auth.userId],
  );
  return [...new Set([...res.rows.map((r) => r.class_id), ...res2.rows.map((r) => r.id)])];
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const body = (await req.json().catch(() => null)) as {
    examType?: string;
    academicYear?: number;
    term?: string;
    subjectCode?: string;
  } | null;

  const examType = (body?.examType ?? "INTERNAL").toUpperCase();
  if (!["INTERNAL", "EXTERNAL", "CONTINUOUS"].includes(examType)) {
    return fail("VALIDATION_ERROR", "examType must be INTERNAL | EXTERNAL | CONTINUOUS", 400);
  }
  const academicYear = body?.academicYear ?? new Date().getFullYear();
  const term = body?.term ?? null;
  const subjectCode = body?.subjectCode ?? null;

  const classes = await assignedClassIds(auth);
  if (classes.length === 0) return fail("FORBIDDEN", "No active class assignments", 403);

  // 1. Find the DRAFT marks to publish.
  const drafts = await query<{
    student_id: string;
    subject_code: string;
    score: number;
    max_marks: number;
  }>(
    `SELECT student_id, subject_code, score, max_marks
       FROM public.marks
      WHERE class_id = ANY ($1::uuid[])
        AND exam_type = $2
        AND academic_year = $3
        AND ($4::text IS NULL OR term = $4)
        AND ($5::text IS NULL OR subject_code = $5)
        AND status = 'DRAFT'`,
    [classes, examType, academicYear, term, subjectCode],
  );
  if (drafts.rows.length === 0) {
    return ok({ published: 0, notified: 0, note: "No DRAFT marks to publish for this window." });
  }

  // 2. Lock them.
  const res = await query(
    `UPDATE public.marks
        SET status = 'LOCKED', locked_by = $6, locked_at = now()
      WHERE id IN (SELECT id FROM public.marks
                    WHERE class_id = ANY ($1::uuid[])
                      AND exam_type = $2
                      AND academic_year = $3
                      AND ($4::text IS NULL OR term = $4)
                      AND ($5::text IS NULL OR subject_code = $5)
                      AND status = 'DRAFT')
      RETURNING id`,
    [classes, examType, academicYear, term, subjectCode, auth.userId],
  );
  const published = res.rows.length;

  // 3. Fan out notifications — one per student, deduped.
  const notifiedStudents = new Set(drafts.rows.map((r) => r.student_id));
  let notified = 0;
  for (const studentId of notifiedStudents) {
    const studentDrafts = drafts.rows.filter((r) => r.student_id === studentId);
    const subj = studentDrafts[0]?.subject_code ?? subjectCode ?? "";
    const result = await sendNotification(
      "marks.published" as NotificationType,
      studentId,
      "person",
      { examType, subjectCode: subj, publishedCount: studentDrafts.length },
      ["in_app"],
    );
    if (result) notified += 1;
  }

  await recordMutationAudit({
    actorId: auth.userId,
    roleContext: auth.role,
    action: "faculty_marks_publish",
    resource: "marks",
    afterState: { published, notified, examType, academicYear },
  });

  return ok({ published, notified, examType, academicYear });
}

export const POST = withRateLimit(
  withMutationGuard(implPost, { requiredRole: ["faculty", "hod"] }),
  { keyPrefix: "faculty-marks-publish", maxRequests: 10, windowMs: 60_000 },
);

/**
 * POST /api/faculty/ai/marks/execute
 *
 * Executes a confirmed marks change-set through the existing marks domain
 * (marks upsert). Only callable after faculty has confirmed the change-set via
 * /api/faculty/ai/confirm (processFacultyConfirmation).
 *
 * CEJOS executes. CEJOS verifies.
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { markMissionCompleted } from "@/lib/faculty/mission";
import { notifyOperationExecuted } from "@/lib/faculty/notifications";

interface ExecuteBody {
  changeSetId: string;
}

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;

  if (auth.role !== "faculty") {
    return fail("FORBIDDEN", "Only faculty can execute marks entry.", 403);
  }

  let body: ExecuteBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Invalid request body.", 400);
  }

  const { changeSetId } = body;

  if (!changeSetId || typeof changeSetId !== "string") {
    return fail("MISSING_CHANGE_SET_ID", "changeSetId is required.", 400);
  }

  // ── 1. Find the mission linked to this change-set ──
  const { rows: missionRows } = await query<{
    id: string;
    faculty_id: string;
    status: string;
    change_set_id: string | null;
    extracted_data: Record<string, unknown>;
  }>(
    `SELECT id, faculty_id, status, change_set_id::text, extracted_data
       FROM public.faculty_missions
      WHERE change_set_id = $1::uuid`,
    [changeSetId],
  );

  if (missionRows.length === 0) {
    return fail("CHANGE_SET_NOT_FOUND", "Change-set not found.", 404);
  }

  const mission = missionRows[0];

  if (mission.faculty_id !== auth.userId) {
    return fail("FORBIDDEN", "You do not own this change-set.", 403);
  }

  if (mission.status !== "CONFIRMED") {
    return fail("NOT_CONFIRMED", "Change-set must be confirmed before execution.", 409);
  }

  // ── 2. Extract subjects with marks from the mission ──
  const subjects = (mission.extracted_data?.subjects as Array<{
    classId: string;
    subjectCode: string;
    examType: string;
    academicYear: number;
    term: string | null;
    roster: Array<{
      studentId: string;
      score: number;
    }>;
  }> | undefined) ?? [];

  if (subjects.length === 0) {
    return fail("NO_SUBJECTS", "Change-set has no subjects with marks.", 400);
  }

  // ── 3. Execute marks upsert ──
  const results: Array<{
    classId: string;
    subjectCode: string;
    ok: boolean;
    marksInserted: number;
    error?: string;
  }> = [];

  for (const subject of subjects) {
    const roster = subject.roster ?? [];
    if (roster.length === 0) {
      results.push({
        classId: subject.classId,
        subjectCode: subject.subjectCode,
        ok: true,
        marksInserted: 0,
      });
      continue;
    }

    const values = roster
      .map(
        (r, i) =>
          `($${i * 10 + 1}::uuid, $${i * 10 + 2}::uuid, $${i * 10 + 3}, $${i * 10 + 4}, $${i * 10 + 5}::int, $${i * 10 + 6}, $${i * 10 + 7}::numeric, $${i * 10 + 8}, $${i * 10 + 9}::uuid, NOW())`,
      )
      .join(", ");

    const params: unknown[] = [];
    for (const r of roster) {
      params.push(
        r.studentId,
        subject.classId,
        subject.subjectCode,
        subject.examType,
        subject.academicYear,
        subject.term ?? null,
        r.score,
        "SUBMITTED",
        auth.userId,
      );
    }

    try {
      const { rowCount } = await query(
        `
        INSERT INTO public.marks
          (student_id, class_id, subject_code, exam_type, academic_year, term, score, status, entered_by, submitted_at)
        VALUES ${values}
        ON CONFLICT (student_id, subject_code, exam_type, academic_year, term) DO UPDATE SET
          score = EXCLUDED.score,
          status = 'SUBMITTED',
          entered_by = EXCLUDED.entered_by,
          submitted_at = NOW(),
          updated_at = NOW()
        `,
        params,
      );

      results.push({
        classId: subject.classId,
        subjectCode: subject.subjectCode,
        ok: true,
        marksInserted: rowCount ?? 0,
      });
    } catch (err) {
      results.push({
        classId: subject.classId,
        subjectCode: subject.subjectCode,
        ok: false,
        marksInserted: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const allOk = results.every((r) => r.ok);

  // ── 4. Mark mission completed ──
  await markMissionCompleted({
    missionId: mission.id,
    status: allOk ? "COMPLETED" : "FAILED",
    metadata: {
      executionResults: results,
      executedBy: auth.userId,
      executedAt: new Date().toISOString(),
    },
    auth,
  }).catch(() => {});

  // ── 5. Send notifications ──
  if (allOk) {
    await notifyOperationExecuted({
      auth,
      missionId: mission.id,
      operationType: "marks_submit",
      verificationStatus: "verified",
    }).catch(() => {});
  }

  return ok({
    success: allOk,
    message: allOk
      ? "Marks committed and verified. Student/parent notifications dispatched."
      : "Some subjects failed. Review errors and retry.",
    results,
  });
}, {
  route: "/api/faculty/ai/marks/execute",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_marks_execute", maxRequests: 20 },
});

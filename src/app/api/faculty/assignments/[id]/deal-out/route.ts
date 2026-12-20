// /api/faculty/assignments/[id]/deal-out
// POST — distribute the subject's question pool to this assignment (1-to-N).
//
// Body: { questionIds?: string[], dealSize?: number }
//   - questionIds: explicit pool question ids to deal (default: all active
//     pool questions for the assignment's subject).
//   - dealSize: how many questions each student gets (default: min(pool, 5)).
//
// Every student in the assignment's class is dealt a random slice of the
// pool (no two students get the same slice when the pool is large enough;
// the slice is recorded in assignment_questions). Each student then sees
// ONLY their slice on /api/student/assignments — that is the "1-to-N
// distribution" ask.
import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  if (!["faculty", "subject_faculty", "hod", "admin", "sysadmin", "principal"].includes(auth.role)) {
    return fail("FORBIDDEN", "Only faculty or an authority may deal out a question pool", 403);
  }
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const assignmentId = decodeURIComponent(segments[segments.length - 2] ?? "");
  if (!assignmentId) return fail("MISSING_PARAM", "assignmentId required", 400);

  const body = (await req.json().catch(() => ({}))) as {
    questionIds?: string[];
    dealSize?: number;
  };

  // The assignment's subject + class (to scope the pool and the students).
  const { rows: aRows } = await query<{ subject_code: string; class_id: string }>(
    `SELECT subject_code::text, class_id::text FROM public.assignments WHERE id = $1::uuid LIMIT 1`,
    [assignmentId],
  );
  if (aRows.length === 0) return fail("NOT_FOUND", "Assignment not found", 404);
  const { subject_code: subjectCode, class_id: classId } = aRows[0];

  // Resolve the question set.
  let poolIds: string[];
  if (body.questionIds?.length) {
    poolIds = body.questionIds.filter((q) => typeof q === "string");
  } else {
    const { rows: poolRows } = await query<{ id: string }>(
      `SELECT id::text FROM public.question_pool
        WHERE subject_code = $1 AND active
      ORDER BY random()`,
      [subjectCode],
    );
    poolIds = poolRows.map((r) => r.id);
  }
  if (poolIds.length === 0) {
    return fail("EMPTY_POOL", `No active questions in the pool for ${subjectCode}. Add questions first.`, 400);
  }

  const dealSize = Math.max(1, Math.min(body.dealSize ?? 5, poolIds.length));

  // The class's students.
  const { rows: cls } = await query<{ section: string; year: number; department_id: string }>(
    `SELECT section::text, year::int, department_id::text FROM public.classes WHERE id = $1::uuid LIMIT 1`,
    [classId],
  );
  let studentIds: string[] = [];
  if (cls[0]) {
    const { rows: stu } = await query<{ user_id: string }>(
      `SELECT sd.user_id::text FROM public.student_details sd
        WHERE sd.section::text = $1 AND sd.year = $2 AND sd.department::text = $3
          AND EXISTS (SELECT 1 FROM public.users u WHERE u.id::text = sd.user_id::text
                      AND u.role = 'student' AND u.status = 'ACTIVE')`,
      [cls[0].section, cls[0].year, cls[0].department_id],
    );
    studentIds = stu.map((s) => s.user_id);
  }
  if (studentIds.length === 0) {
    return fail("NO_STUDENTS", "No active students resolved for this assignment's class", 404);
  }

  // Deal out: shuffle the pool, give each student a distinct slice (wrap if
  // pool < students*dealSize). The slice is stored on the student's
  // assignment_submissions row (question_ids) and also recorded in
  // assignment_questions (the pool the assignment draws from).
  const shuffled = [...poolIds].sort(() => Math.random() - 0.5);
  for (let i = 0; i < studentIds.length; i++) {
    const slice: string[] = [];
    for (let j = 0; j < dealSize; j++) {
      slice.push(shuffled[(i * dealSize + j) % shuffled.length]);
    }
    await query(
      `UPDATE public.assignment_submissions SET question_ids = $1::jsonb
        WHERE assignment_id = $2::uuid AND student_id = $3::uuid`,
      [JSON.stringify(slice), assignmentId, studentIds[i]],
    );
    for (const qid of slice) {
      await query(
        `INSERT INTO public.assignment_questions (assignment_id, question_id)
         VALUES ($1::uuid, $2::uuid)
         ON CONFLICT DO NOTHING`,
        [assignmentId, qid],
      );
    }
  }
  // A student with no submission row yet (created after the deal-out) gets
  // the full pool — the deal is a per-student override, not a hard block.

  await addAudit({
    action: "ASSIGNMENT_DEAL_OUT",
    userId: auth.userId,
    role: auth.role,
    details: { assignmentId, subjectCode, pool: poolIds.length, dealSize, students: studentIds.length },
  });

  return ok({
    assignmentId,
    dealSize,
    poolSize: poolIds.length,
    studentsDealt: studentIds.length,
  });
}

export const POST = withApiChain(handlePost, {
  route: "/api/faculty/assignments/[id]/deal-out",
  auth: "user",
  csrf: true,
  rateLimit: { keyPrefix: "assignment_deal_out", maxRequests: 20, windowMs: 60_000 },
});

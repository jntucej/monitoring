// /api/student/assignments
//
// GET — the calling student's own assignments, joined with their own
// submission status (PENDING/SUBMITTED/LATE/GRADED/ABSENT) + marks/feedback.
// Drives the thin student/assignments page. A student sees only assignments
// for the classes they're enrolled in.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  if (auth.role !== "student") {
    return fail("FORBIDDEN", "Student endpoint", 403);
  }

  // The student's class triple (section / year / department).
  // student_details.department is the code that matches classes.department_id
  // (the legacy `branch` column duplicates it — match either so both seed
  // shapes resolve).
  const { rows: sd } = await query<{ user_id: string; section: string; year: number; branch: string | null; department: string | null }>(
    `SELECT user_id::text, section::text, year::int, branch::text, department::text
       FROM public.student_details WHERE user_id = $1::uuid LIMIT 1`,
    [auth.userId],
  );
  if (sd.length === 0) return ok({ assignments: [] });
  const s = sd[0];

  // Assignments for the classes matching this student's class triple.
  // The live `assignments` table has `max_marks` (numeric). Read the real
  // column so this endpoint doesn't 500 on `column a.max_score does not exist`.
  const { rows: assignments } = await query<{
    id: string; class_id: string; title: string; description: string | null;
    due_at: string; max_marks: number | null; subject_code: string;
  }>(
    `SELECT a.id::text, a.class_id::text, a.title, a.description,
            a.due_at::text, a.max_marks, a.subject_code
       FROM public.assignments a
       JOIN public.classes c ON c.id = a.class_id
      WHERE c.section::text = $1 AND c.year = $2
        AND c.department_id::text IN (SELECT v FROM unnest($3::text[]) AS v)
      ORDER BY a.due_at ASC`,
    [s.section, s.year, [s.department, s.branch].filter(Boolean) as string[]],
  );

  // The live `assignment_submissions` table stores the score in `marks`.
  // Each row now also carries `question_ids` — this student's dealt slice
  // from the question pool (the 1-to-N distribution). Resolve the actual
  // question text so the student sees only what was assigned to them.
  const out = []
  for (const a of assignments) {
    const { rows: sub } = await query<{
      submitted_at: string | null; grade: number | null; feedback: string | null;
      question_ids: unknown;
    }>(
      `SELECT submitted_at, marks AS grade, feedback, question_ids
         FROM public.assignment_submissions
        WHERE assignment_id = $1::uuid AND student_id = $2::uuid
        LIMIT 1`,
      [a.id, auth.userId],
    );
    const s = sub[0];
    const dealtIds: string[] = Array.isArray(s?.question_ids)
      ? (s?.question_ids as unknown as string[])
      : [];
    // Resolve dealt question text (only when a deal-out happened).
    let dealtQuestions: Array<{ id: string; question: string; marks: number | null }> = [];
    if (dealtIds.length > 0) {
      const { rows: qRows } = await query<{ id: string; question: string; marks: number | null }>(
        `SELECT id::text, question, marks::float8
           FROM public.question_pool
          WHERE id = ANY($1::uuid[])
          ORDER BY question`,
        [dealtIds],
      );
      dealtQuestions = qRows;
    }
    out.push({
      id: a.id,
      classId: a.class_id,
      subjectCode: a.subject_code,
      title: a.title,
      description: a.description,
      dueAt: a.due_at,
      maxMarks: a.max_marks,
      myStatus: s?.submitted_at ? (s.grade != null ? "GRADED" : "SUBMITTED") : "PENDING",
      myMarks: s?.grade ?? null,
      myFeedback: s?.feedback ?? null,
      dealtQuestions,
      submitted: 0,
      total: 0,
    });
  }

  return ok({ assignments: out });
}

export const GET = withAuthorization(handleGet);

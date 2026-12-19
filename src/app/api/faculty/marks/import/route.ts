// /api/faculty/marks/import
// POST — CSV bulk import of marks for one of the caller's classes.
//
// CSV columns (header row, case-insensitive, roll OR student id either works):
//   roll,subject,exam_type,score,max,term
//   25JJ1A0506,CS101,INTERNAL,42,50,1
//
//   - roll        roll number / unique_id (matches users.unique_id)
//   - subject     subject code (e.g. CS101)
//   - exam_type   INTERNAL | EXTERNAL | CONTINUOUS   (default INTERNAL)
//   - score       0..max
//   - max         max marks (default 100)
//   - term        optional term/semester label (default "")
//
// The class is derived from the caller's assignments + the subject code, so
// one CSV can carry multiple subjects for the classes the faculty teaches.
// Each row is upserted as DRAFT (same semantics as /api/faculty/marks POST);
// publishing + student notification happens on /api/faculty/marks/publish.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

interface Row {
  roll: string | null;
  subject: string;
  examType: string;
  score: number;
  max: number;
  term: string;
}

function parseCsv(text: string): string[][] {
  // Minimal CSV: split lines, split on commas, trim, drop empty.
  // Quoted fields are NOT supported — keep the format flat for faculty.
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => l.split(",").map((c) => c.trim()));
}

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
  const text = await req.text();
  const rows = parseCsv(text);
  if (rows.length < 2) {
    return fail(
      "VALIDATION_ERROR",
      "CSV must have a header row and at least one data row",
      400,
    );
  }

  const header = rows[0].map((h) => h.toLowerCase());
  const col = (name: string, fallback: number) => {
    const i = header.indexOf(name);
    return i >= 0 ? i : fallback;
  };
  const iRoll = col("roll", 0);
  const iSubject = col("subject", 1);
  const iExam = col("exam_type", 2);
  const iScore = col("score", 3);
  const iMax = col("max", 4);
  const iTerm = col("term", 5);

  const classes = await assignedClassIds(auth);
  if (classes.length === 0) {
    return fail("FORBIDDEN", "No active class assignments", 403);
  }

  const academicYear = new Date().getFullYear();
  let inserted = 0;
  const errors: string[] = [];

  for (const row of rows.slice(1)) {
    const roll = (row[iRoll] ?? "").trim();
    const subject = (row[iSubject] ?? "").trim();
    const examType = ((row[iExam] ?? "INTERNAL").trim() || "INTERNAL").toUpperCase();
    const scoreRaw = (row[iScore] ?? "").trim();
    const maxRaw = (row[iMax] ?? "100").trim();
    const term = (row[iTerm] ?? "").trim();

    if (!roll || !subject || scoreRaw === "") {
      errors.push(`row ${row.length ? rows.indexOf(row) + 1 : "?"}: missing roll/subject/score`);
      continue;
    }
    const score = Number(scoreRaw);
    const max = maxRaw ? Number(maxRaw) : 100;
    if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0 || score < 0 || score > max) {
      errors.push(`row ${roll}: score ${scoreRaw} out of range for max ${max}`);
      continue;
    }
    if (!["INTERNAL", "EXTERNAL", "CONTINUOUS"].includes(examType)) {
      errors.push(`row ${roll}: exam_type ${examType} must be INTERNAL|EXTERNAL|CONTINUOUS`);
      continue;
    }

    // Resolve the student by roll number.
    const stu = await query<{ id: string }>(
      `SELECT id FROM public.users WHERE unique_id = $1 LIMIT 1`,
      [roll],
    );
    if (stu.rows.length === 0) {
      errors.push(`row ${roll}: student not found`);
      continue;
    }

    // Resolve the class that matches this subject from the faculty's classes.
    const cls = await query<{ class_id: string }>(
      `SELECT ca.class_id
         FROM public.faculty_assignments ca
         JOIN public.class_schedule cs ON cs.class_id = ca.class_id
        WHERE ca.faculty_id = $1 AND ca.status = 'ACTIVE'
          AND cs.subject_code = $2
        LIMIT 1`,
      [auth.userId, subject],
    );
    if (cls.rows.length === 0) {
      errors.push(`row ${roll}: subject ${subject} not assigned to any of your classes`);
      continue;
    }
    if (!classes.includes(cls.rows[0].class_id)) {
      errors.push(`row ${roll}: class for ${subject} not accessible`);
      continue;
    }

    const res = await query(
      `INSERT INTO public.marks
         (student_id, class_id, subject_code, exam_type, academic_year, term,
          max_marks, score, status, entered_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'DRAFT', $9)
       ON CONFLICT (student_id, subject_code, exam_type, academic_year, term)
       DO UPDATE SET score = EXCLUDED.score, max_marks = EXCLUDED.max_marks,
                     status = 'DRAFT', updated_at = now()
       RETURNING id`,
      [stu.rows[0].id, cls.rows[0].class_id, subject, examType, academicYear, term, max, score, auth.userId],
    );
    if (res.rows.length > 0) inserted += 1;
  }

  await recordMutationAudit({
    actorId: auth.userId,
    roleContext: auth.role,
    action: "faculty_marks_import",
    resource: "marks",
    afterState: { inserted, errors: errors.length },
  });

  if (inserted === 0 && errors.length > 0) {
    return fail("VALIDATION_ERROR", `Import failed: ${errors.slice(0, 5).join("; ")}`, 400);
  }

  return ok({
    inserted,
    skipped: errors.length,
    errors: errors.slice(0, 10),
    note: "Marks stored as DRAFT. Publish via /api/faculty/marks/publish to lock and notify students.",
  });
}

export const POST = withRateLimit(
  withMutationGuard(implPost, { requiredRole: ["faculty", "hod"] }),
  { keyPrefix: "faculty-marks-import", maxRequests: 10, windowMs: 60_000 },
);

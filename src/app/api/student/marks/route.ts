// /api/student/marks/route.ts
// Read-only grade card: only PUBLISHED marks are visible (STEP 3.1).
// Drafts/submitted/locked marks stay invisible to the student.
//
// Response shape (backward compatible):
//   { userId, gradeCard: [...] }            — unchanged
//   { ..., summary: { overallPct, ... },
//     subjects: [...], byExamType: [...] }  — additive analytics

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type MarkRow = {
  subject_code: string | null;
  exam_type: string;
  academic_year: number;
  term: string | null;
  max_marks: number;
  score: number | null;
  published_at: string | null;
};

export function summarizeMarks(rows: MarkRow[]) {
  let totalScore = 0;
  let totalMax = 0;
  const subjectMap = new Map<
    string,
    { code: string; score: number; max: number; assessments: number; latest: string | null; halves: number[][] }
  >();
  const examTypeMap = new Map<string, { score: number; max: number; count: number }>();

  for (const row of rows) {
    if (row.score === null || row.max_marks <= 0) continue;
    totalScore += row.score;
    totalMax += row.max_marks;

    const code = (row.subject_code ?? "General").trim() || "General";
    const subject = subjectMap.get(code) ?? {
      code,
      score: 0,
      max: 0,
      assessments: 0,
      latest: null,
      halves: [[], []],
    };
    subject.score += row.score;
    subject.max += row.max_marks;
    subject.assessments += 1;
    if (row.published_at && (!subject.latest || row.published_at > subject.latest)) {
      subject.latest = row.published_at;
    }
    subject.halves[subject.assessments % 2 === 0 ? 1 : 0].push((row.score / row.max_marks) * 100);
    subjectMap.set(code, subject);

    const examType = examTypeMap.get(row.exam_type) ?? { score: 0, max: 0, count: 0 };
    examType.score += row.score;
    examType.max += row.max_marks;
    examType.count += 1;
    examTypeMap.set(row.exam_type, examType);
  }

  const avg = (values: number[]) =>
    values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

  const subjects = Array.from(subjectMap.values()).map((s) => {
    const first = avg(s.halves[0]);
    const second = avg(s.halves[1]);
    const diff = first !== null && second !== null ? second - first : 0;
    return {
      code: s.code,
      averagePct: s.max > 0 ? Math.round((s.score / s.max) * 1000) / 10 : 0,
      assessments: s.assessments,
      latestPublishedAt: s.latest,
      trend: (diff > 2 ? "up" : diff < -2 ? "down" : "flat") as "up" | "down" | "flat",
    };
  });
  subjects.sort((a, b) => b.averagePct - a.averagePct);

  const byExamType = Array.from(examTypeMap.entries())
    .map(([examType, v]) => ({
      examType,
      averagePct: v.max > 0 ? Math.round((v.score / v.max) * 1000) / 10 : 0,
      count: v.count,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    summary: {
      overallPct: totalMax > 0 ? Math.round((totalScore / totalMax) * 1000) / 10 : null,
      publishedCount: rows.length,
      totalScore,
      totalMax,
    },
    subjects,
    byExamType,
  };
}

async function implGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const { rows } = await query<
    Omit<MarkRow, "max_marks" | "score"> & { max_marks: string; score: string | null }
  >(
    `SELECT subject_code, exam_type, academic_year, term, max_marks::text AS max_marks,
            score::text AS score, published_at
       FROM public.marks
      WHERE student_id = $1 AND status = 'PUBLISHED'
      ORDER BY academic_year ASC, term NULLS LAST, published_at NULLS LAST`,
    [auth.userId],
  );

  const markRows: MarkRow[] = rows.map((r) => ({
    ...r,
    max_marks: Number(r.max_marks),
    score: r.score === null ? null : Number(r.score),
  }));

  return ok({
    userId: auth.userId,
    gradeCard: markRows.map((r) => ({
      subject: r.subject_code,
      examType: r.exam_type,
      academicYear: r.academic_year,
      term: r.term,
      maxMarks: r.max_marks,
      score: r.score,
      publishedAt: r.published_at,
    })),
    ...summarizeMarks(markRows),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/marks",
  auth: "user",
  requiredRole: ["student", "parent", "guardian", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "student-marks", maxRequests: 30, windowMs: 60_000 },
});

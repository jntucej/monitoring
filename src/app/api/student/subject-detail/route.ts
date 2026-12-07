// src/app/api/student/subject-detail/route.ts
//
// GET /api/student/subject-detail?code=CS502
//
// Per-subject detail for the signed-in student: subject metadata (name,
// semester, credits), faculty, and the student's own recorded sessions.
//
// Source of truth is the same layer that powers /api/student/attendance:
// attendance_records.meta->>'subject_code' (the subject-mapping layer seeded
// from assignments.subject_code). Subject names/credits live in
// course_offerings. Timetable slots (period/hall/faculty) are optional —
// class_periods is not populated in every deployment, so we degrade to
// "TBA" instead of inventing data.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

const PRESENT_STATUSES = new Set(["PRESENT", "IN", "LATE"]);

interface OfferingRow {
  course_code: string;
  course_name: string | null;
  program_code: string | null;
  semester_no: number | null;
  credits: number | null;
  category: string | null;
}

interface SessionRow {
  date: string;
  time_in: string | null;
  time_out: string | null;
  status: string | null;
  class_count: string | null;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const userId = auth.userId;
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return fail("VALIDATION", "subject code is required", 400);

  const { rows: sdRows } = await query<{
    department: string | null;
    year: number | null;
    section: string | null;
    semester: string | null;
    branch: string | null;
  }>(
    `SELECT sd.department, sd.year, sd.section, sd.semester, sd.branch
       FROM public.student_details sd WHERE sd.user_id = $1::uuid LIMIT 1`,
    [userId],
  );
  const sd = sdRows[0];

  // Subject metadata — course_offerings is the catalogue of record.
  const { rows: offeringRows } = await query<OfferingRow>(
    `SELECT co.course_code, co.course_name, co.program_code, co.semester_no,
            co.credits, co.category
       FROM public.course_offerings co
      WHERE co.course_code = $1
      ORDER BY (co.program_code = $2) DESC NULLS LAST, co.semester_no DESC NULLS LAST
      LIMIT 1`,
    [code, sd?.branch ?? sd?.department ?? "CSE"],
  );
  const offering = offeringRows[0] ?? null;

  // The student's own sessions for this subject (most recent first).
  const { rows: sessionRows } = await query<SessionRow>(
    `SELECT ar.date::text AS date,
            to_char(ar.time_in, 'HH24:MI') AS time_in,
            to_char(ar.time_out, 'HH24:MI') AS time_out,
            ar.status,
            NULL::text AS class_count
       FROM public.attendance_records ar
      WHERE ar.person_id = $1::uuid
        AND ar.meta->>'subject_code' = $2
      ORDER BY ar.date DESC
      LIMIT 120`,
    [userId, code],
  );

  // Class-mate attendance per session date (same subject, same dept/year/section).
  const classCount = new Map<string, number>();
  if (sd?.department && sd.year && sd.section) {
    const { rows: countRows } = await query<{ date: string; present: string }>(
      `SELECT ar.date::text AS date, COUNT(*)::text AS present
         FROM public.attendance_records ar
         JOIN public.student_details s2 ON s2.user_id = ar.person_id
        WHERE ar.meta->>'subject_code' = $1
          AND s2.department = $2 AND s2.year = $3 AND s2.section = $4
          AND ar.status = ANY($5::text[])
        GROUP BY ar.date`,
      [code, sd.department, sd.year, sd.section, Array.from(PRESENT_STATUSES)],
    );
    for (const r of countRows) classCount.set(r.date, Number(r.present));
  }

  // Optional timetable + faculty enrichment. faculty_assignments is the
  // canonical faculty↔subject↔class mapping; class_periods supplies the
  // slot. Both can be empty in read-only/seed deployments, so we degrade to
  // null and "TBA" rather than inventing data.
  const { rows: facultyRows } = await query<{
    faculty_id: string | null;
    faculty_name: string | null;
    hall: string | null;
    period_no: number | null;
    day_of_week: number | null;
    start_time: string | null;
    end_time: string | null;
  }>(
    `SELECT fa.faculty_id, u.name AS faculty_name, cp.hall,
            cp.period_no, cp.day_of_week,
            to_char(cp.start_time, 'HH24:MI') AS start_time,
            to_char(cp.end_time, 'HH24:MI') AS end_time
       FROM public.faculty_assignments fa
       LEFT JOIN public.users u ON u.id = fa.faculty_id
       LEFT JOIN public.class_periods cp
         ON cp.class_id = fa.class_id AND cp.faculty_id = fa.faculty_id
      WHERE fa.subject_code = $1 AND fa.is_active IS TRUE
      ORDER BY cp.day_of_week NULLS LAST, cp.period_no NULLS LAST
      LIMIT 1`,
    [code],
  );
  const slot = facultyRows[0] ?? null;

  const sessions = sessionRows.map((r) => {
    const present = PRESENT_STATUSES.has((r.status ?? "").toUpperCase());
    return {
      sessionDate: r.date,
      periodNo: slot?.period_no ?? 0,
      topic: null,
      facultyName: slot?.faculty_name ?? "TBA",
      hall: slot?.hall ?? null,
      startTime: slot?.start_time ?? null,
      endTime: slot?.end_time ?? null,
      // Gate timestamps for this session, when the record carries them.
      checkIn: r.time_in,
      checkOut: r.time_out,
      // "students present in this session" — class-wide signal, not a fake total.
      attendanceCount: classCount.get(r.date) ?? (present ? 1 : 0),
      studentPresent: present,
      status: (r.status ?? "UNKNOWN").toUpperCase(),
    };
  });

  const present = sessions.filter((s) => s.studentPresent).length;
  const absent = sessions.length - present;
  const attendancePct = sessions.length > 0 ? Math.round((present / sessions.length) * 100) : 0;

  return ok({
    code,
    name: offering?.course_name ?? code,
    programCode: offering?.program_code ?? sd?.branch ?? null,
    semesterNo: offering?.semester_no ?? (sd?.semester ? Number(sd.semester) : null),
    credits: offering?.credits ?? null,
    category: offering?.category ?? null,
    faculty: slot?.faculty_name ?? "TBA",
    facultyId: slot?.faculty_id ?? null,
    totalSessions: sessions.length,
    present,
    absent,
    attendancePct,
    sessions,
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/student/subject-detail",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student_subject_detail", maxRequests: 60, windowMs: 60_000 },
});

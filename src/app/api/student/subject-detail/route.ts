// src/app/api/student/subject-detail/route.ts
//
// GET /api/student/subject-detail?code=CS301
//
// Per-subject detail: attendance summary + sessions for that subject.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const userId = auth.userId;
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return fail("VALIDATION", "subject code is required", 400);

  const { rows: sdRows } = await query<{
    department_id: string | null; year: number | null; section: string | null;
  }>(
    `SELECT sd.department_id, sd.year, sd.section
       FROM public.student_details sd WHERE sd.user_id = $1::uuid LIMIT 1`,
    [userId],
  );
  const sd = sdRows[0];
  if (!sd?.department_id || !sd.year || !sd.section) {
    return ok({ code, name: code, faculty: "TBA", facultyId: null, totalSessions: 0, present: 0, absent: 0, attendancePct: 0, sessions: [] });
  }

  const { rows: classRows } = await query<{ id: string }>(
    `SELECT id FROM public.classes WHERE department_id = $1 AND year = $2 AND section = $3 LIMIT 1`,
    [sd.department_id, sd.year, sd.section],
  );
  const classId = classRows[0]?.id;
  if (!classId) {
    return ok({ code, name: code, faculty: "TBA", facultyId: null, totalSessions: 0, present: 0, absent: 0, attendancePct: 0, sessions: [] });
  }

  // Find the faculty and name for this subject code
  const { rows: periodRows } = await query<{
    faculty_id: string | null; faculty_name: string | null;
  }>(
    `SELECT cp.faculty_id, u.name AS faculty_name
       FROM public.class_periods cp
       LEFT JOIN public.users u ON u.id = cp.faculty_id
      WHERE cp.class_id = $1 AND cp.subject_code = $2
      LIMIT 1`,
    [classId, code],
  );
  const facultyId = periodRows[0]?.faculty_id ?? null;
  const facultyName = periodRows[0]?.faculty_name ?? "TBA";

  // Find subject name from subjects table if exists
  const { rows: subjRows } = await query<{ name: string }>(
    `SELECT name FROM public.subjects WHERE code = $1 LIMIT 1`,
    [code],
  );
  const subjectName = subjRows[0]?.name ?? code;

  // Get all sessions for this subject (from class_periods + attendance)
  const { rows: allPeriods } = await query<{
    period_no: number; day_of_week: number;
    start_time: string; end_time: string;
    faculty_id: string | null; faculty_name: string | null; hall: string | null;
  }>(
    `SELECT cp.period_no, cp.day_of_week, cp.start_time::text, cp.end_time::text,
            cp.faculty_id, u.name AS faculty_name, cp.hall
       FROM public.class_periods cp
       LEFT JOIN public.users u ON u.id = cp.faculty_id
      WHERE cp.class_id = $1 AND cp.subject_code = $2`,
    [classId, code],
  );

  // Student's attendance records
  const today = new Date();
  const fromDate = new Date(today);
  fromDate.setDate(fromDate.getDate() - 30);
  const fromStr = fromDate.toISOString().slice(0, 10);
  const toStr = today.toISOString().slice(0, 10);

  const { rows: studentAtt } = await query<{
    date: string; time_in: string | null; time_out: string | null; status: string;
  }>(
    `SELECT ar.date::text, ar.time_in::text, ar.time_out::text, ar.status
       FROM public.attendance_records ar
      WHERE ar.person_id = $1::uuid AND ar.date >= $2::date AND ar.date <= $3::date`,
    [userId, fromStr, toStr],
  );
  const studentAttMap = new Map(studentAtt.map((r) => [r.date, r]));

  // Daily attendance counts for this class
  const { rows: dailyCounts } = await query<{ date: string; count: string }>(
    `SELECT ar.date::text, COUNT(*)::text AS count
       FROM public.attendance_records ar
      WHERE ar.date >= $1::date AND ar.date <= $2::date
        AND ar.person_id IN (SELECT sd.user_id FROM public.student_details sd WHERE sd.department_id = $3 AND sd.year = $4 AND sd.section = $5)
      GROUP BY ar.date`,
    [fromStr, toStr, sd.department_id, sd.year, sd.section],
  );
  const dailyCountMap = new Map(dailyCounts.map((r) => [r.date, parseInt(r.count, 10)]));

  const sessions: Array<{
    sessionDate: string; periodNo: number; topic: string | null;
    facultyName: string | null; hall: string | null;
    startTime: string | null; endTime: string | null;
    attendanceCount: number; studentPresent: boolean;
  }> = [];

  const cur = new Date(fromDate);
  while (cur <= today) {
    const dateStr = cur.toISOString().slice(0, 10);
    const att = studentAttMap.get(dateStr);
    if (!att) { cur.setDate(cur.getDate() + 1); continue; }

    const dow = cur.getDay();
    const dbDow = dow === 0 ? 7 : dow;
    const matchingPeriods = allPeriods.filter((p) => p.day_of_week === dbDow || p.day_of_week === dow);

    for (const p of matchingPeriods) {
      sessions.push({
        sessionDate: dateStr,
        periodNo: p.period_no,
        topic: code,
        facultyName: p.faculty_name,
        hall: p.hall,
        startTime: p.start_time,
        endTime: p.end_time,
        attendanceCount: dailyCountMap.get(dateStr) ?? 0,
        studentPresent: att.status === "PRESENT" || att.status === "LATE",
      });
    }
    cur.setDate(cur.getDate() + 1);
  }

  sessions.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));

  const present = sessions.filter((s) => s.studentPresent).length;
  const absent = sessions.length - present;
  const attendancePct = sessions.length > 0 ? Math.round((present / sessions.length) * 100) : 0;

  return ok({
    code,
    name: subjectName,
    faculty: facultyName,
    facultyId,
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
// src/app/api/student/session-overview/route.ts
//
// GET /api/student/session-overview
//
// Returns ONLY completed class sessions (sessions where attendance was taken).
// Each session shows: date, period, subject (topic), faculty (who taught),
// hall, time, how many members attended, and the student's own status.
//
// Derived from class_periods + attendance_records.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

interface SessionRecord {
  sessionDate: string;
  periodNo: number;
  subjectCode: string | null;
  facultyId: string | null;
  facultyName: string | null;
  hall: string | null;
  startTime: string | null;
  endTime: string | null;
  attendanceCount: number;
  studentPresent: boolean;
  studentTimeIn: string | null;
  studentTimeOut: string | null;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const userId = auth.userId;

  // Resolve student's class
  const { rows: sdRows } = await query<{
    department_id: string | null; year: number | null; section: string | null;
  }>(
    `SELECT sd.department_id, sd.year, sd.section
       FROM public.student_details sd
      WHERE sd.user_id = $1::uuid
      LIMIT 1`,
    [userId],
  );
  const sd = sdRows[0];
  if (!sd?.department_id || !sd.year || !sd.section) {
    return ok({ sessions: [], summary: { total: 0, present: 0, absent: 0 } });
  }

  const { rows: classRows } = await query<{ id: string }>(
    `SELECT id FROM public.classes WHERE department_id = $1 AND year = $2 AND section = $3 LIMIT 1`,
    [sd.department_id, sd.year, sd.section],
  );
  const classId = classRows[0]?.id;
  if (!classId) {
    return ok({ sessions: [], summary: { total: 0, present: 0, absent: 0 } });
  }

  const today = new Date();
  const fromDate = new Date(today);
  fromDate.setDate(fromDate.getDate() - 30);
  const fromStr = fromDate.toISOString().slice(0, 10);
  const toStr = today.toISOString().slice(0, 10);

  // Student's own attendance records (only sessions where they were marked)
  const { rows: studentAtt } = await query<{
    date: string; time_in: string | null; time_out: string | null; status: string;
  }>(
    `SELECT ar.date::text, ar.time_in::text, ar.time_out::text, ar.status
       FROM public.attendance_records ar
      WHERE ar.person_id = $1::uuid
        AND ar.date >= $2::date AND ar.date <= $3::date`,
    [userId, fromStr, toStr],
  );
  if (studentAtt.length === 0) {
    return ok({ sessions: [], summary: { total: 0, present: 0, absent: 0 } });
  }

  const studentAttMap = new Map(studentAtt.map((r) => [r.date, r]));

  // Daily attendance counts for this class
  const { rows: dailyCounts } = await query<{
    date: string; count: string;
  }>(
    `SELECT ar.date::text, COUNT(*)::text AS count
       FROM public.attendance_records ar
      WHERE ar.date >= $1::date AND ar.date <= $2::date
        AND ar.person_id IN (
          SELECT sd.user_id FROM public.student_details sd
           WHERE sd.department_id = $3 AND sd.year = $4 AND sd.section = $5
        )
      GROUP BY ar.date`,
    [fromStr, toStr, sd.department_id, sd.year, sd.section],
  );
  const dailyCountMap = new Map(dailyCounts.map((r) => [r.date, parseInt(r.count, 10)]));

  // Timetable periods for this class
  const { rows: periods } = await query<{
    period_no: number; day_of_week: number;
    start_time: string; end_time: string;
    subject_code: string | null; faculty_id: string | null;
    faculty_name: string | null; hall: string | null;
  }>(
    `SELECT cp.period_no, cp.day_of_week,
            cp.start_time::text, cp.end_time::text,
            cp.subject_code, cp.faculty_id,
            u.name AS faculty_name, cp.hall
       FROM public.class_periods cp
       LEFT JOIN public.users u ON u.id = cp.faculty_id
      WHERE cp.class_id = $1
      ORDER BY cp.day_of_week, cp.period_no`,
    [classId],
  );

  const sessions: SessionRecord[] = [];
  const cur = new Date(fromDate);
  while (cur <= today) {
    const dateStr = cur.toISOString().slice(0, 10);
    const att = studentAttMap.get(dateStr);
    // Only include sessions that actually happened (student has an attendance record)
    if (!att) { cur.setDate(cur.getDate() + 1); continue; }

    const dow = cur.getDay();
    const dbDow = dow === 0 ? 7 : dow;
    const matchingPeriods = periods.filter((p) => p.day_of_week === dbDow || p.day_of_week === dow);

    for (const p of matchingPeriods) {
      sessions.push({
        sessionDate: dateStr,
        periodNo: p.period_no,
        subjectCode: p.subject_code,
        facultyId: p.faculty_id,
        facultyName: p.faculty_name,
        hall: p.hall,
        startTime: p.start_time,
        endTime: p.end_time,
        attendanceCount: dailyCountMap.get(dateStr) ?? 0,
        studentPresent: att.status === "PRESENT" || att.status === "LATE",
        studentTimeIn: att.time_in,
        studentTimeOut: att.time_out,
      });
    }
    cur.setDate(cur.getDate() + 1);
  }

  sessions.sort((a, b) => {
    if (a.sessionDate !== b.sessionDate) return b.sessionDate.localeCompare(a.sessionDate);
    return a.periodNo - b.periodNo;
  });

  const present = sessions.filter((s) => s.studentPresent).length;
  const absent = sessions.length - present;

  return ok({
    sessions,
    summary: { total: sessions.length, present, absent },
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/student/session-overview",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student_session_overview", maxRequests: 60, windowMs: 60_000 },
});
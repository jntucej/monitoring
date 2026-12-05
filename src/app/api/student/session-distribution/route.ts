// src/app/api/student/session-distribution/route.ts
//
// GET /api/student/session-distribution
//
// Distribution overview for sessions that already happened.
// Returns per-session: who taught, what topic, hall, time, attendance
// distribution (total present, total absent, per-student breakdown with
// check-in/check-out times).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

interface StudentBreakdown {
  name: string;
  rollNo: string;
  present: boolean;
  timeIn: string | null;
  timeOut: string | null;
}

interface SessionDistribution {
  sessionDate: string;
  periodNo: number;
  subjectCode: string | null;
  facultyId: string | null;
  facultyName: string | null;
  hall: string | null;
  startTime: string | null;
  endTime: string | null;
  totalAttended: number;
  totalAbsent: number;
  totalEnrolled: number;
  students: StudentBreakdown[];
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
    return ok({ sessions: [], summary: { totalSessions: 0, totalPresent: 0, totalAbsent: 0 } });
  }

  const { rows: classRows } = await query<{ id: string }>(
    `SELECT id FROM public.classes WHERE department_id = $1 AND year = $2 AND section = $3 LIMIT 1`,
    [sd.department_id, sd.year, sd.section],
  );
  const classId = classRows[0]?.id;
  if (!classId) {
    return ok({ sessions: [], summary: { totalSessions: 0, totalPresent: 0, totalAbsent: 0 } });
  }

  const today = new Date();
  const fromDate = new Date(today);
  fromDate.setDate(fromDate.getDate() - 30);
  const fromStr = fromDate.toISOString().slice(0, 10);
  const toStr = today.toISOString().slice(0, 10);

  // Timetable periods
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

  // All students in this class
  const { rows: students } = await query<{
    id: string; name: string; unique_id: string;
  }>(
    `SELECT u.id, u.name, u.unique_id
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE sd.department_id = $1 AND sd.year = $2 AND sd.section = $3
      ORDER BY u.name`,
    [sd.department_id, sd.year, sd.section],
  );

  // All attendance records for this class in range
  const { rows: attRecords } = await query<{
    person_id: string; date: string; time_in: string | null; time_out: string | null; status: string;
  }>(
    `SELECT ar.person_id, ar.date::text, ar.time_in::text, ar.time_out::text, ar.status
       FROM public.attendance_records ar
      WHERE ar.date >= $1::date AND ar.date <= $2::date
        AND ar.person_id IN (SELECT sd.user_id FROM public.student_details sd WHERE sd.department_id = $3 AND sd.year = $4 AND sd.section = $5)`,
    [fromStr, toStr, sd.department_id, sd.year, sd.section],
  );

  // Group attendance by date
  const attByDate = new Map<string, Map<string, { time_in: string | null; time_out: string | null; status: string }>>();
  for (const r of attRecords) {
    if (!attByDate.has(r.date)) attByDate.set(r.date, new Map());
    attByDate.get(r.date)!.set(r.person_id, { time_in: r.time_in, time_out: r.time_out, status: r.status });
  }

  const sessions: SessionDistribution[] = [];
  let totalPresent = 0;
  let totalAbsent = 0;

  const cur = new Date(fromDate);
  while (cur <= today) {
    const dateStr = cur.toISOString().slice(0, 10);
    const attMap = attByDate.get(dateStr);
    if (!attMap || attMap.size === 0) { cur.setDate(cur.getDate() + 1); continue; }

    const dow = cur.getDay();
    const dbDow = dow === 0 ? 7 : dow;
    const matchingPeriods = periods.filter((p) => p.day_of_week === dbDow || p.day_of_week === dow);

    for (const p of matchingPeriods) {
      const studentBreakdown: StudentBreakdown[] = students.map((st) => {
        const att = attMap.get(st.id);
        const present = att ? (att.status === "PRESENT" || att.status === "LATE") : false;
        return {
          name: st.name,
          rollNo: st.unique_id,
          present,
          timeIn: att?.time_in ?? null,
          timeOut: att?.time_out ?? null,
        };
      });

      const presentCount = studentBreakdown.filter((s) => s.present).length;
      const absentCount = studentBreakdown.length - presentCount;
      totalPresent += presentCount;
      totalAbsent += absentCount;

      sessions.push({
        sessionDate: dateStr,
        periodNo: p.period_no,
        subjectCode: p.subject_code,
        facultyId: p.faculty_id,
        facultyName: p.faculty_name,
        hall: p.hall,
        startTime: p.start_time,
        endTime: p.end_time,
        totalAttended: presentCount,
        totalAbsent: absentCount,
        totalEnrolled: students.length,
        students: studentBreakdown,
      });
    }
    cur.setDate(cur.getDate() + 1);
  }

  sessions.sort((a, b) => {
    if (a.sessionDate !== b.sessionDate) return b.sessionDate.localeCompare(a.sessionDate);
    return a.periodNo - b.periodNo;
  });

  return ok({
    sessions,
    summary: {
      totalSessions: sessions.length,
      totalPresent,
      totalAbsent,
      totalStudents: students.length,
    },
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/student/session-distribution",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student_session_distribution", maxRequests: 30, windowMs: 60_000 },
});
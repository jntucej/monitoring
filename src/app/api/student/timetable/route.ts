// /api/student/timetable
//
// GET — the student's read-only weekly timetable. Returns the class periods
// for the classes the student belongs to, grouped by day-of-week, with the
// faculty name + subject code + hall + start/end time. Read-only for students:
// they cannot edit; only faculty/HOD can change class_periods.
//
// Query: ?week=YYYY-MM-DD (optional, defaults to current week). The endpoint
// returns the same weekly schedule regardless of date (class_periods is the
// master template); the date is echoed back so the UI can show "week of X".

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import { getHolidays, holidaysAffectingClass, holidayDateMap } from "@/lib/holidays";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const week = req.nextUrl.searchParams.get("week");

  // Resolve the student's classes (from student_details.class_id + the
  // enrollment table). The enrollment table name has drifted across
  // migrations (course_enrollments is live; the legacy `enrollments`
  // alias may not exist) — fall back silently when it's absent.
  const classRes = await query<{ class_id: string }>(
    `SELECT class_id FROM public.student_details WHERE user_id = $1
     UNION
     SELECT class_id FROM public.course_enrollments WHERE student_id = $1`,
    [auth.userId]
  ).catch(async () => {
    // course_enrollments missing or schema-mismatched → student_details only.
    const fallback = await query<{ class_id: string }>(
      `SELECT class_id FROM public.student_details WHERE user_id = $1`,
      [auth.userId]
    ).catch(() => ({ rows: [] as { class_id: string }[] }));
    return { rows: (fallback as { rows: { class_id: string }[] }).rows ?? [] };
  });

  const classIds = classRes.rows.map((r) => r.class_id);
  if (classIds.length === 0) {
    return ok({ week: week ?? new Date().toISOString().slice(0, 10), days: [] });
  }

  const rows = await query<{
    class_id: string;
    class_name: string | null;
    year: number | null;
    section: string | null;
    period_no: number;
    day_of_week: number;
    start_time: string;
    end_time: string;
    hall: string | null;
    faculty_name: string | null;
    subject_code: string | null;
    slot_status: string | null;
  }>(
    `SELECT cp.class_id,
            c.name AS class_name, c.year, c.section,
            cp.period_no, cp.day_of_week,
            to_char(cp.start_time, 'HH24:MI') AS start_time,
            to_char(cp.end_time, 'HH24:MI') AS end_time,
            cp.hall, cp.slot_status,
            COALESCE(u.name, 'TBA') AS faculty_name,
            (SELECT fa.subject_code FROM public.faculty_assignments fa
               WHERE fa.class_id = cp.class_id AND fa.faculty_id = cp.faculty_id
               LIMIT 1) AS subject_code
       FROM public.class_periods cp
       JOIN public.classes c ON c.id = cp.class_id
       LEFT JOIN public.users u ON u.id = cp.faculty_id
      WHERE cp.class_id = ANY($1::uuid[])
        AND cp.slot_status IN ('SCHEDULED', 'CONFIRMED')
      ORDER BY cp.day_of_week, cp.start_time`,
    [classIds]
  ).catch(() => ({ rows: [] as { class_id: string; class_name: string | null; year: number | null; section: string | null; period_no: number; day_of_week: number; start_time: string; end_time: string; hall: string | null; faculty_name: string | null; subject_code: string | null; slot_status: string | null }[] }));

  // Holidays for the current week affecting any of the student's classes.
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(now); monday.setDate(now.getDate() + mondayOffset);
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  const fmt = (x: Date) => x.toISOString().slice(0, 10);
  const allHolidays = await getHolidays(fmt(monday), fmt(sunday));
  // Union of class-scoped holiday maps across the student's classes + campus.
  const holidayMap = new Map<string, string>();
  for (const h of allHolidays.filter((x) => x.target_type === "campus")) {
    holidayMap.set(h.exception_date, h.reason);
  }
  for (const cid of classIds) {
    for (const [d, reason] of holidayDateMap(allHolidays, cid)) holidayMap.set(d, reason);
  }
  const holidayForDow = (dow: number): string | null => {
    // dow here is 0=Sun..6=Sat; map to the week's date.
    const date = new Date(monday); date.setDate(monday.getDate() + ((dow + 6) % 7));
    return holidayMap.get(fmt(date)) ?? null;
  };

  const days = [0, 1, 2, 3, 4, 5, 6].map((dow) => ({
    dayOfWeek: dow,
    label: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow],
    isHoliday: holidayForDow(dow) != null,
    holidayReason: holidayForDow(dow),
    periods: rows.rows
      .filter((r) => r.day_of_week === dow)
      .map((r) => ({
        classId: r.class_id,
        className: r.class_name ?? `${r.year}-${r.section}`,
        periodNo: r.period_no,
        start: r.start_time,
        end: r.end_time,
        hall: r.hall,
        faculty: r.faculty_name ?? "TBA",
        subject: r.subject_code,
        status: r.slot_status ?? "SCHEDULED",
      })),
  }));

  return ok({
    week: week ?? now.toISOString().slice(0, 10),
    holidays: allHolidays,
    days,
  });
}

export const GET = withApiChain(implGet, { route: "/api/student/timetable" });

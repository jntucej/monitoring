// src/app/api/faculty/attendance/upcoming/route.ts
//
// GET /api/faculty/attendance/upcoming?days=2[&facultyId=<uuid>]
//
// The authoritative "what can I actually see as an upcoming class?" feed for
// the Attendance Command Center. A session is only returned in `confirmed`
// when it passes the strict predicate in
// src/lib/attendance/confirmed-upcoming.ts:
//
//   scheduled  → a real timetable slot exists and is not blocked
//   upcoming   → start time is still in the future
//   confirmed  → class_confirmations.status = CONFIRMED (or slot CONFIRMED)
//   not blocked→ no holiday, cancellation or skipped period
//
// Everything else is returned in `excluded` with a status + reason so the UI
// can route it to its own badge/history instead of mislabelling it upcoming.

import { NextRequest } from "next/server";
import type { QueryResultRow } from "pg";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { sessionIdFor, toISTDateForCron } from "@/lib/class-session";
import {
  minutesFromMidnight,
  nowMinutesFromMidnight,
  splitConfirmedUpcoming,
  type UpcomingCandidate,
} from "@/lib/attendance/confirmed-upcoming";
import type { AuthContext } from "@/lib/authContext";

const AUTHORITY = new Set(["hod", "vice_principal", "principal", "admin", "sysadmin"]);
const BLOCKED_SLOT_STATUSES = new Set(["cancelled", "canceled", "skipped", "suspended", "no"]);

interface TimetableRow {
  class_id: string;
  period_no: number;
  start_time: string;
  end_time: string;
  hall: string | null;
  faculty_id: string | null;
  slot_status: string | null;
  class_name: string | null;
  section: string | null;
  year: number | null;
  faculty_name: string | null;
}

interface UpcomingSession extends UpcomingCandidate {
  sessionId: string;
  classId: string;
  className: string;
  section: string | null;
  year: number | null;
  subjectCode: string | null;
  subjectName: string | null;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  facultyId: string | null;
  facultyName: string | null;
  sessionDate: string;
  confirmationState: string;
  slotStatus: string | null;
  isSkipped: boolean;
  enrolled: number;
  atRisk: number;
}

/** IST calendar day-of-week, 1=Mon..7=Sun (class_periods convention). */
function dayOfWeekIST(dateIST: string): number {
  const gdc = new Date(`${dateIST}T00:00:00Z`).getUTCDay();
  return ((gdc + 6) % 7) + 1;
}

function addDays(dateIST: string, days: number): string {
  const d = new Date(`${dateIST}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Missing optional tables (older deployments) degrade to "no data". */
async function safeQuery<T extends QueryResultRow>(sql: string, params: unknown[]): Promise<T[]> {
  try {
    const { rows } = await query<T>(sql, params);
    return rows;
  } catch {
    return [];
  }
}

async function implGet(req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const url = new URL(req.url);
  const requestedDays = Number(url.searchParams.get("days") ?? "2");
  const days = Number.isFinite(requestedDays) ? Math.min(7, Math.max(1, Math.round(requestedDays))) : 2;
  const explicitFaculty = url.searchParams.get("facultyId");

  const isAuthority = AUTHORITY.has(auth.role);
  if (auth.role !== "faculty" && auth.role !== "staff" && !isAuthority) {
    return fail("FORBIDDEN", "Only faculty or an authority may view upcoming classes", 403);
  }

  // Faculty/staff always see their own sessions; authorities may scope by faculty.
  const facultyScope: string | null =
    auth.role === "faculty" || auth.role === "staff"
      ? auth.userId
      : explicitFaculty ?? null;

  const now = new Date();
  const today = toISTDateForCron(now);
  const nowMinutes = nowMinutesFromMidnight(now);
  const dates = Array.from({ length: days }, (_, i) => addDays(today, i));

  // ── 1. Timetable rows for the requested days ──────────────────────────────
  const sessionRows: Array<{ date: string; row: TimetableRow }> = [];
  for (const date of dates) {
    const dow = dayOfWeekIST(date);
    const rows = await safeQuery<TimetableRow>(
      `SELECT cp.class_id, cp.period_no,
              to_char(cp.start_time, 'HH24:MI') AS start_time,
              to_char(cp.end_time, 'HH24:MI') AS end_time,
              cp.hall, cp.faculty_id, cp.slot_status,
              c.name AS class_name, c.section, c.year,
              u.name AS faculty_name
         FROM public.class_periods cp
         JOIN public.classes c ON c.id = cp.class_id
         LEFT JOIN public.users u ON u.id = cp.faculty_id
        WHERE cp.day_of_week = $1
          AND ($2::uuid IS NULL OR cp.faculty_id = $2::uuid)
        ORDER BY cp.start_time, c.section`,
      [dow, facultyScope],
    );
    for (const row of rows) sessionRows.push({ date, row });
  }

  if (sessionRows.length === 0) {
    return ok({
      date: today,
      nowMinutes,
      confirmed: [],
      excluded: [],
      counts: { CONFIRMED_UPCOMING: 0, PENDING: 0, CANCELLED: 0, SKIPPED: 0, HOLIDAY: 0, PAST: 0, UNSCHEDULED: 0 },
      total: 0,
    });
  }

  // ── 2. Subject mapping (faculty_assignments) + offering names ─────────────
  const classIds = Array.from(new Set(sessionRows.map((s) => s.row.class_id)));
  const facultyIds = Array.from(
    new Set(sessionRows.map((s) => s.row.faculty_id).filter((x): x is string => Boolean(x))),
  );
  const assignments = await safeQuery<{ class_id: string; faculty_id: string; subject_code: string }>(
    `SELECT class_id, faculty_id::text AS faculty_id, subject_code
       FROM public.faculty_assignments
      WHERE class_id = ANY($1::uuid[]) AND is_active`,
    [classIds],
  );
  const subjectByClassFaculty = new Map<string, string>();
  for (const a of assignments) subjectByClassFaculty.set(`${a.class_id}:${a.faculty_id}`, a.subject_code);

  const subjectCodes = Array.from(
    new Set(
      Array.from(subjectByClassFaculty.values()),
    ),
  );
  const offerings = subjectCodes.length
    ? await safeQuery<{ course_code: string; course_name: string | null }>(
        `SELECT course_code, course_name FROM public.course_offerings WHERE course_code = ANY($1::text[])`,
        [subjectCodes],
      )
    : [];
  const subjectNameByCode = new Map(offerings.map((o) => [o.course_code, o.course_name]));

  // ── 2b. Enrolled headcount + at-risk count per class
  //       (student_details is the enrollment; at-risk = aggregate attendance
  //        below the live eligibility threshold — never a hardcoded value) ──
  const enrolledByClass = new Map<string, number>();
  const atRiskByClass = new Map<string, number>();
  const enrolled = await safeQuery<{ class_id: string; enrolled: number }>(
    `SELECT c.id::text AS class_id, count(u.id)::int AS enrolled
       FROM public.classes c
       LEFT JOIN public.student_details sd
         ON sd.section::text = c.section::text
        AND sd.year = c.year
        AND sd.branch = c.department_id
       LEFT JOIN public.users u
         ON u.id = sd.user_id AND u.role = 'student' AND u.status = 'ACTIVE'
      WHERE c.id = ANY($1::uuid[])
      GROUP BY c.id`,
    [classIds],
  );
  for (const e of enrolled) enrolledByClass.set(e.class_id, e.enrolled);

  const thresholdRow = await safeQuery<{ min_attendance_pct: string }>(
    `SELECT min_attendance_pct
       FROM public.config_exam_eligibility_rules ORDER BY id LIMIT 1`,
    [],
  );
  const threshold = Number(thresholdRow[0]?.min_attendance_pct ?? 75);
  const atRisk = await safeQuery<{ class_id: string; at_risk: number }>(
    `SELECT c.id::text AS class_id,
            COUNT(*) FILTER (
              WHERE ar.conducted > 0
                AND (ar.presented * 100.0 / ar.conducted) < $2
            )::int AS at_risk
       FROM public.classes c
       JOIN public.student_details sd
         ON sd.section::text = c.section::text
        AND sd.year = c.year
        AND sd.branch = c.department_id
       JOIN public.users u
         ON u.id = sd.user_id AND u.role = 'student' AND u.status = 'ACTIVE'
       LEFT JOIN (
         SELECT person_id::text AS person_id,
                COUNT(*) FILTER (WHERE status IN ('present','late'))::int AS presented,
                COUNT(*)::int AS conducted
           FROM public.attendance_records
          GROUP BY person_id
       ) ar ON ar.person_id = u.id
      WHERE c.id = ANY($1::uuid[])
      GROUP BY c.id`,
    [classIds, threshold],
  );
  for (const r of atRisk) atRiskByClass.set(r.class_id, r.at_risk);

  // ── 3. Confirmation state per (session, faculty) ──────────────────────────
  // Subject code from faculty_assignments matches class-session.ts — NOT row.hall.
  const subjectForRow = (row: TimetableRow): string | null =>
    row.faculty_id ? subjectByClassFaculty.get(`${row.class_id}:${row.faculty_id}`) ?? null : null;
  const sessionIds = sessionRows.map(({ date, row }) =>
    sessionIdFor(row.class_id, subjectForRow(row), date, row.period_no),
  );
  const confirmations = facultyIds.length
    ? await safeQuery<{ session_id: string; faculty_id: string; status: string }>(
        `SELECT session_id, faculty_id::text AS faculty_id, status
           FROM public.class_confirmations
          WHERE session_id = ANY($1::text[]) AND faculty_id = ANY($2::uuid[])`,
        [sessionIds, facultyIds],
      )
    : [];
  const confirmationByKey = new Map(
    confirmations.map((c) => [`${c.session_id}:${c.faculty_id}`, c.status]),
  );

  // ── 4. Holidays + class-specific blocking events ──────────────────────────
  // schedule_exceptions is absent in some trimmed deployments; safeQuery
  // returns [] rather than failing the whole feed.
  const holidays = await safeQuery<{ target_type: string; target_id: string; exception_date: string }>(
    `SELECT target_type, target_id, exception_date::text AS exception_date
       FROM public.schedule_exceptions
      WHERE override_mode = 'holiday' AND exception_date = ANY($1::date[])`,
    [dates],
  );
  const holidayCampus = new Set(holidays.filter((h) => h.target_type === "campus").map((h) => h.exception_date));
  const holidayClasses = new Set(
    holidays.filter((h) => h.target_type === "class").map((h) => `${h.exception_date}:${h.target_id}`),
  );

  const events = await safeQuery<{ class_id: string; session_date: string; type: string }>(
    `SELECT class_id::text AS class_id, session_date::text AS session_date, type
       FROM public.class_flexible
      WHERE session_date = ANY($1::date[])
        AND approval_state IN ('approved', 'auto_approved')
        AND (type ILIKE '%SKIP%' OR type ILIKE '%CANCEL%')`,
    [dates],
  );
  const skippedClassDays = new Set(events.map((e) => `${e.session_date}:${e.class_id}`));

  // ── 5. Build candidates and classify with the strict predicate ────────────
  const candidates: UpcomingSession[] = sessionRows.map(({ date, row }) => {
    // Subject code comes from faculty_assignments (matching class-session.ts),
    // never from `hall` (which is the room, not the subject).
    const assignmentSubject = row.faculty_id
      ? subjectByClassFaculty.get(`${row.class_id}:${row.faculty_id}`) ?? null
      : null;
    const subjectCode = assignmentSubject;
    const sessionId = sessionIdFor(row.class_id, subjectCode, date, row.period_no);
    const confirmationState = row.faculty_id
      ? confirmationByKey.get(`${sessionId}:${row.faculty_id}`) ?? "NOT_SCHEDULED"
      : "NOT_SCHEDULED";
    const slotStatus = row.slot_status?.toLowerCase() ?? null;
    const isBlockedSlot = slotStatus != null && BLOCKED_SLOT_STATUSES.has(slotStatus);
    const isSkipped =
      skippedClassDays.has(`${date}:${row.class_id}`) || slotStatus === "skipped";
    const isHoliday =
      holidayCampus.has(date) || holidayClasses.has(`${date}:${row.class_id}`);
    const confirmedByFaculty =
      confirmationState === "CONFIRMED" || slotStatus === "confirmed";

    return {
      sessionId,
      classId: row.class_id,
      className: row.class_name ?? row.class_id,
      section: row.section,
      year: row.year,
      subjectCode,
      subjectName: subjectCode ? subjectNameByCode.get(subjectCode) ?? null : null,
      periodNo: row.period_no,
      startTime: row.start_time,
      endTime: row.end_time,
      startMinutesFromMidnight: minutesFromMidnight(row.start_time) ?? 0,
      nowMinutesFromMidnight: nowMinutes,
      room: row.hall,
      facultyId: row.faculty_id,
      facultyName: row.faculty_name,
      sessionDate: date,
      confirmationState,
      slotStatus: row.slot_status,
      enrolled: enrolledByClass.get(row.class_id) ?? 0,
      atRisk: atRiskByClass.get(row.class_id) ?? 0,
      isScheduled: true,
      confirmedByFaculty,
      isHoliday,
      isCancelledOrSkipped:
        isBlockedSlot || isSkipped || confirmationState === "CANCELLED",
      isSkipped,
    };
  });

  const { confirmed, excluded, counts } = splitConfirmedUpcoming(candidates);

  return ok({
    date: today,
    nowMinutes,
    days,
    total: candidates.length,
    counts,
    confirmed: confirmed.map((c) => ({ ...c.candidate, status: c.status, reason: c.reason })),
    excluded: excluded.map((c) => ({ ...c.candidate, status: c.status, reason: c.reason })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/attendance/upcoming",
  auth: "user",
  requiredRole: ["faculty", "staff", "hod", "principal", "vice_principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty-attendance-upcoming", maxRequests: 120, windowMs: 60_000 },
});

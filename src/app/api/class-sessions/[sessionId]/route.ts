// /api/class-sessions/[sessionId]
//
// GET — one class session in full: the timetable slot, the class, the
// faculty, the roster with each student's attendance for that session's
// date, and the student-review aggregate. Powers the session detail page at
// /class-sessions/[sessionId], which the HOD timetable and faculty
// attendance rows drill into.
//
// Session ids are derived hashes. We resolve them in this order:
//   1. public.class_session_markers (written for every ended session)
//   2. public.class_periods.id (a timetable slot id, used by the schedule UI)
//   3. public.class_sessions.session_id (the live-session source, if present)
//
// Null-tolerant: every optional lookup degrades to null/empty rather than
// failing the whole request.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function getSessionId(req: NextRequest): string {
  const segs = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segs[segs.length - 1] ?? "");
}

function normalize(status: string | null): "present" | "absent" | "late" | "none" {
  const s = (status ?? "").toLowerCase();
  if (s === "present") return "present";
  if (s === "absent") return "absent";
  if (s === "late" || s === "delayed") return "late";
  return "none";
}

interface ResolvedSession {
  classId: string;
  periodNo: number;
  facultyId: string | null;
  sessionDate: string;
  startTime: string | null;
  endTime: string | null;
  hall: string | null;
  dayOfWeek: number | null;
}

async function resolveSession(sessionId: string): Promise<ResolvedSession | null> {
  // 1. Marker table (reliable inverse for derived ids).
  const marker = await query<{
    class_id: string;
    period: number;
    faculty_id: string | null;
    session_date: string;
  }>(
    `SELECT class_id::text, period, faculty_id::text, session_date::text
       FROM public.class_session_markers WHERE session_id = $1 LIMIT 1`,
    [sessionId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  if (marker.rows[0]) {
    const m = marker.rows[0];
    return {
      classId: m.class_id,
      periodNo: m.period,
      facultyId: m.faculty_id,
      sessionDate: m.session_date,
      startTime: null,
      endTime: null,
      hall: null,
      dayOfWeek: null,
    };
  }

  // 2. Timetable slot id.
  if (UUID_RE.test(sessionId)) {
    const period = await query<{
      class_id: string;
      period_no: number;
      faculty_id: string | null;
      day_of_week: number;
      start_time: string;
      end_time: string;
      hall: string | null;
    }>(
      `SELECT class_id::text, period_no, faculty_id::text, day_of_week,
              start_time::text, end_time::text, hall
         FROM public.class_periods WHERE id = $1 LIMIT 1`,
      [sessionId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    if (period.rows[0]) {
      const p = period.rows[0];
      return {
        classId: p.class_id,
        periodNo: p.period_no,
        facultyId: p.faculty_id,
        sessionDate: new Date().toISOString().slice(0, 10),
        startTime: p.start_time,
        endTime: p.end_time,
        hall: p.hall,
        dayOfWeek: p.day_of_week,
      };
    }
  }

  // 3. Live-session table, when the deployment has it.
  const live = await query<{
    class_id: string;
    period_no: number;
    faculty_id: string | null;
    session_date: string;
    start_time: string;
    end_time: string;
  }>(
    `SELECT class_id::text, period_no, faculty_id::text, session_date::text,
            start_time::text, end_time::text
       FROM public.class_sessions WHERE session_id = $1 LIMIT 1`,
    [sessionId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  if (live.rows[0]) {
    const s = live.rows[0];
    return {
      classId: s.class_id,
      periodNo: s.period_no,
      facultyId: s.faculty_id,
      sessionDate: s.session_date,
      startTime: s.start_time,
      endTime: s.end_time,
      hall: null,
      dayOfWeek: null,
    };
  }

  return null;
}

async function implGet(req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const sessionId = getSessionId(req);
  if (!sessionId) return fail("VALIDATION_ERROR", "sessionId required", 400);

  const resolved = await resolveSession(sessionId);
  if (!resolved) return fail("SESSION_NOT_FOUND", "This session is not on the timetable", 404);

  const { rows: classRows } = await query<{
    id: string;
    name: string | null;
    section: string;
    year: number;
    department_id: string;
    room_number: string | null;
    class_teacher_id: string | null;
  }>(
    `SELECT id::text, name, section, year, department_id, room_number, class_teacher_id::text
       FROM public.classes WHERE id = $1 LIMIT 1`,
    [resolved.classId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  if (classRows.length === 0) return fail("NOT_FOUND", "Class not found", 404);
  const cls = classRows[0];

  if (
    auth.role === "hod" &&
    auth.departmentId &&
    cls.department_id !== auth.departmentId
  ) {
    return fail("FORBIDDEN", "Caller has no access to this session", 403);
  }

  // Fill times from the timetable slot if the marker path did not carry them.
  let startTime = resolved.startTime;
  let endTime = resolved.endTime;
  let hall = resolved.hall;
  if (!startTime || !endTime) {
    const slot = await query<{ start_time: string; end_time: string; hall: string | null }>(
      `SELECT start_time::text, end_time::text, hall
         FROM public.class_periods
        WHERE class_id = $1 AND period_no = $2
        ORDER BY day_of_week ASC LIMIT 1`,
      [resolved.classId, resolved.periodNo],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    if (slot.rows[0]) {
      startTime = startTime ?? slot.rows[0].start_time;
      endTime = endTime ?? slot.rows[0].end_time;
      hall = hall ?? slot.rows[0].hall;
    }
  }

  const facultyId = resolved.facultyId ?? cls.class_teacher_id;
  let facultyName: string | null = null;
  if (facultyId) {
    const f = await query<{ name: string }>(
      `SELECT name FROM public.users WHERE id = $1 LIMIT 1`,
      [facultyId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
    facultyName = f.rows[0]?.name ?? null;
  }

  // Roster resolved by the (department, year, section) tuple — the same
  // grouping the class attendance endpoint uses (no student↔class FK).
  const roster = await query<{
    id: string;
    name: string;
    roll: string;
    status: string | null;
    time_in: string | null;
  }>(
    `SELECT u.id, u.name,
            COALESCE(sd.roll, u.unique_id, u.email) AS roll,
            ar.status,
            ar.time_in::text AS time_in
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN LATERAL (
         SELECT status, time_in
           FROM public.attendance_records
          WHERE person_id = u.id
            AND date = $4::date
          ORDER BY created_at DESC NULLS LAST
          LIMIT 1
       ) ar ON true
      WHERE u.role = 'student'
        AND u.status = 'ACTIVE'
        AND u.department_id = $1
        AND sd.year = $2
        AND sd.section = $3
      ORDER BY sd.roll, u.name
      LIMIT 500`,
    [cls.department_id, cls.year, cls.section, resolved.sessionDate],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  const students = roster.rows.map((r) => ({
    id: r.id,
    name: r.name,
    roll: r.roll,
    status: normalize(r.status),
    timeIn: r.time_in,
  }));

  const marked = students.filter((s) => s.status !== "none").length;
  const summary = {
    total: students.length,
    present: students.filter((s) => s.status === "present").length,
    absent: students.filter((s) => s.status === "absent").length,
    late: students.filter((s) => s.status === "late").length,
    notMarked: students.length - marked,
  };

  const reviews = await query<{ count: string; average: string | null }>(
    `SELECT COUNT(*)::text AS count, AVG(rating)::text AS average
       FROM public.class_session_reviews WHERE session_id = $1`,
    [sessionId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });

  // Live / upcoming / ended is time-based (same rule as /api/class-sessions/live).
  const now = new Date();
  const nowDate = now.toISOString().slice(0, 10);
  const nowTime = now.toTimeString().slice(0, 5);
  let status: "live" | "upcoming" | "ended" | "scheduled" = "scheduled";
  if (startTime && endTime) {
    if (resolved.sessionDate === nowDate) {
      if (nowTime >= startTime && nowTime < endTime) status = "live";
      else if (nowTime >= endTime) status = "ended";
      else status = "upcoming";
    } else if (resolved.sessionDate < nowDate) {
      status = "ended";
    } else {
      status = "upcoming";
    }
  }

  const dow =
    resolved.dayOfWeek ??
    (() => {
      const d = new Date(`${resolved.sessionDate}T00:00:00`);
      return Number.isNaN(d.getTime()) ? null : d.getDay() || 7;
    })();

  return ok({
    session: {
      sessionId,
      classId: cls.id,
      className: cls.name ?? `${cls.department_id} ${cls.year}${cls.section}`,
      section: cls.section,
      year: cls.year,
      department: cls.department_id,
      periodNo: resolved.periodNo,
      startTime,
      endTime,
      room: hall ?? cls.room_number,
      facultyId,
      facultyName,
      sessionDate: resolved.sessionDate,
      dayOfWeek: dow,
      dayName: dow ? DAY_NAMES[dow] ?? null : null,
      status,
    },
    students,
    summary,
    reviews: {
      count: Number(reviews.rows[0]?.count ?? 0),
      average: reviews.rows[0]?.average != null ? Number(reviews.rows[0].average) : null,
    },
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/class-sessions/[sessionId]",
  auth: "user",
  requiredRole: [
    "hod", "dean", "principal", "vice_principal", "supervisor",
    "faculty", "admin", "sysadmin",
  ],
});

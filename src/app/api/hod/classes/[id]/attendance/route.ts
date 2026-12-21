// /api/hod/classes/[id]/attendance
// GET — HOD class-level attendance overview.
// Returns the class metadata, its roster with REAL per-student attendance
// (today's status + 30-day rate), and a summary. Powers the class attendance
// drill-down page at /hod/classes/[id]/attendance.
//
// The roster is resolved by the (department_id, year, section) tuple — the
// same grouping the classes API uses (there is no direct student↔class FK).

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface ClassDbRow {
  id: string;
  department_id: string;
  year: number;
  section: string;
  name: string | null;
  room_number: string | null;
  class_teacher_id: string | null;
  teacher_name: string | null;
}

interface RosterRow {
  id: string;
  name: string;
  roll: string;
  year: number | null;
  section: string | null;
  hostel_block: string | null;
  present: number;
  absent: number;
  late: number;
  total_classes: number;
  attendance_rate: number | null;
  today_status: string | null;
}

interface LeaveRow {
  user_id: string;
  from_ts: string;
  to_ts: string;
  status: string;
  reason: string;
}

function getClassId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // .../classes/<id>/attendance → <id>
  return decodeURIComponent(segments[segments.length - 2] ?? "");
}

function normalizeToday(status: string | null): "present" | "absent" | "late" | "none" {
  const s = (status ?? "").toLowerCase();
  if (s === "present") return "present";
  if (s === "absent") return "absent";
  if (s === "late" || s === "delayed") return "late";
  return "none";
}

async function implGet(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  const classId = getClassId(req);
  if (!classId) return fail("BAD_REQUEST", "Missing class id", 400);

  const { rows: classRows } = await query<ClassDbRow>(
    `SELECT c.id, c.department_id, c.year, c.section, c.name, c.room_number,
            c.class_teacher_id, u.name AS teacher_name
       FROM public.classes c
       LEFT JOIN public.users u ON u.id = c.class_teacher_id
      WHERE c.id::text = $1 LIMIT 1`,
    [classId],
  );
  if (classRows.length === 0) return fail("NOT_FOUND", "Class not found", 404);

  const cls = classRows[0];
  const isPrivileged = ["admin", "sysadmin"].includes(auth.role);
  if (!isPrivileged && auth.role === "hod" && cls.department_id !== auth.departmentId) {
    return fail("FORBIDDEN", "Caller has no access to this class", 403);
  }

  const { rows } = await query<RosterRow>(
    `SELECT
       u.id,
       u.name,
       COALESCE(sd.roll, u.unique_id, u.email) AS roll,
       sd.year,
       sd.section,
       sd.hostel_block,
       COALESCE(a.present, 0)::int AS present,
       COALESCE(a.absent, 0)::int AS absent,
       COALESCE(a.late, 0)::int AS late,
       (COALESCE(a.present, 0) + COALESCE(a.absent, 0) + COALESCE(a.late, 0))::int AS total_classes,
       CASE
         WHEN (COALESCE(a.present, 0) + COALESCE(a.absent, 0) + COALESCE(a.late, 0)) > 0
         THEN ROUND(
           100.0 * COALESCE(a.present, 0) /
           (COALESCE(a.present, 0) + COALESCE(a.absent, 0) + COALESCE(a.late, 0)), 1)
         ELSE NULL
       END::float AS attendance_rate,
       t.status AS today_status
     FROM public.users u
     LEFT JOIN public.student_details sd ON sd.user_id = u.id
     LEFT JOIN LATERAL (
       SELECT
         COUNT(*) FILTER (WHERE LOWER(ar.status) = 'present') AS present,
         COUNT(*) FILTER (WHERE LOWER(ar.status) = 'absent') AS absent,
         COUNT(*) FILTER (WHERE LOWER(ar.status) IN ('late', 'delayed')) AS late
       FROM public.attendance_records ar
       WHERE ar.person_id = u.id
         AND ar.date >= CURRENT_DATE - interval '30 days'
     ) a ON true
     LEFT JOIN LATERAL (
       SELECT LOWER(ar.status) AS status
       FROM public.attendance_records ar
       WHERE ar.person_id = u.id
         AND ar.date = CURRENT_DATE
       ORDER BY ar.created_at DESC NULLS LAST
       LIMIT 1
     ) t ON true
     WHERE u.role = 'student'
       AND u.status = 'ACTIVE'
       AND u.department_id = $1
       AND sd.year = $2
       AND sd.section = $3
     ORDER BY sd.roll, u.name
     LIMIT 500`,
    [cls.department_id, cls.year, cls.section],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as RosterRow[] }; });

  const students = rows.map((r) => ({
    id: r.id,
    name: r.name,
    roll: r.roll,
    year: r.year,
    section: r.section,
    hostelBlock: r.hostel_block,
    present: r.present,
    absent: r.absent,
    late: r.late,
    totalClasses: r.total_classes,
    attendanceRate: r.attendance_rate,
    todayStatus: normalizeToday(r.today_status),
    leaveCovered: false,
    riskLevel:
      r.attendance_rate == null
        ? "ok"
        : r.attendance_rate < 60
          ? "critical"
          : r.attendance_rate < 75
            ? "warn"
            : "ok",
  }));
  // leaveCovered is attached per-student below (leave-aware flag).

  // Leave-aware absences: today's "absent" rows whose student holds an
  // in-window hostel-leave request (GATE_ISSUED or PARENT_ACKNOWLEDGED,
  // warden-approved) are flagged so the HOD knows who is legitimately out
  // (hostel student not at class, leave approved) vs. no-show.
  let leaveCoveredToday = 0;
  try {
    const activeToday = new Date().toISOString().slice(0, 10);
    const { rows: leaves } = await query<LeaveRow>(
      `SELECT user_id, to_char(from_ts, 'YYYY-MM-DD') AS from_ts,
              to_char(to_ts, 'YYYY-MM-DD') AS to_ts, status, reason
         FROM public.leave_requests
        WHERE status IN ('GATE_ISSUED','PARENT_ACKNOWLEDGED','WARDEN_APPROVED')
          AND to_ts >= $1::date AND from_ts <= $1::date
        LIMIT 200`,
      [activeToday],
    );
    const leaveUserIds = new Set(leaves.map((lv) => lv.user_id));
    for (const s of students) {
      if (leaveUserIds.has(s.id) && s.todayStatus === "absent") {
        leaveCoveredToday++;
        s.leaveCovered = true;
      }
    }
  } catch (e) {
    console.error("[hod-class-attendance] leave-aware flag failed", e instanceof Error ? e.message : e);
  }

  const marked = students.filter((s) => s.todayStatus !== "none").length;
  const summary = {
    total: students.length,
    present: students.filter((s) => s.todayStatus === "present").length,
    absent: students.filter((s) => s.todayStatus === "absent").length,
    leaveCoveredToday,
    late: students.filter((s) => s.todayStatus === "late").length,
    notMarked: students.length - marked,
    atRisk: students.filter((s) => s.riskLevel !== "ok").length,
    averageRate:
      students.length > 0
        ? Number(
            (
              students.reduce((acc, s) => acc + (s.attendanceRate ?? 0), 0) /
              (students.filter((s) => s.attendanceRate != null).length || 1)
            ).toFixed(1),
          )
        : null,
  };

  return ok({
    class: {
      id: cls.id,
      name: cls.name ?? `${cls.department_id} ${cls.year}${cls.section}`,
      year: cls.year,
      section: cls.section,
      department: cls.department_id,
      room: cls.room_number,
      teacherId: cls.class_teacher_id,
      teacherName: cls.teacher_name,
    },
    students,
    summary,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/classes/[id]/attendance",
  auth: "user",
  requiredRole: ["hod", "dean", "principal", "vice_principal", "supervisor", "admin", "sysadmin"],
});

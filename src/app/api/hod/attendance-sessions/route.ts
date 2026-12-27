// GET /api/hod/attendance-sessions
//
// HOD "what's running / just ended / needs follow-up" session surface.
//
// Ties four sources that are otherwise scattered across pages:
//   1. class_sessions (live)      — which session is running right now
//   2. class_session_markers      — which just ended today (roster recorded)
//   3. attendance_records          — who was marked absent/late in those sessions
//   4. attendance_condonations     — open disputes on those absences
//   5. leave_requests (HOD dept)  — students away on approved hostel leave
//
// Returns one row per session with the roll-call state and the follow-up
// signals (open disputes, leave-covered absences) so the HOD sees who is
// legitimately out vs. who no-showed vs. who filed a dispute — in one view.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface SessionRow {
  session_id: string;
  class_id: string;
  class_label: string;
  period_no: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room: string;
  faculty_id: string | null;
  faculty_name: string | null;
  session_date: string;
  status: "live" | "ended" | "upcoming";
  confirmation_state: string | null;
  roster_size: number;
  present: number;
  absent: number;
  late: number;
  open_disputes: number;
  leave_covered_absences: number;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD/admin only", 403);
  }
  const deptClause = auth.role === "hod" && auth.departmentId
    ? "AND c.department_id = $1"
    : "";
  const deptParams: unknown[] = auth.role === "hod" && auth.departmentId ? [auth.departmentId] : [];

  const today = new Date().toISOString().slice(0, 10);
  const params: unknown[] = [...deptParams, today];

  const { rows } = await query<SessionRow>(
    `SELECT
       m.session_id,
       m.class_id,
       COALESCE(c.name, m.class_id::text) AS class_label,
       m.period_no,
       m.day_of_week,
       m.start_time::text AS start_time,
       m.end_time::text   AS end_time,
       COALESCE(cp.hall, c.room_number, '') AS room,
       cp.faculty_id,
       u.name AS faculty_name,
       $2::date::text AS session_date,
       CASE
         WHEN (CURRENT_TIME::time) BETWEEN m.start_time AND m.end_time THEN 'live'
         WHEN m.end_time <  CURRENT_TIME::time THEN 'ended'
         ELSE 'upcoming'
       END AS status,
       m.confirmation_state,
       (SELECT COUNT(*) FROM public.student_details sd WHERE sd.department = c.department_id AND sd.year = c.year AND sd.section = c.section) AS roster_size,
       COALESCE((SELECT ad.present  FROM public.attendance_daily ad WHERE ad.class_id = m.class_id AND ad.date = $2 LIMIT 1), 0) AS present,
       COALESCE((SELECT ad.absent   FROM public.attendance_daily ad WHERE ad.class_id = m.class_id AND ad.date = $2 LIMIT 1), 0) AS absent,
       COALESCE((SELECT ad.late     FROM public.attendance_daily ad WHERE ad.class_id = m.class_id AND ad.date = $2 LIMIT 1), 0) AS late,
       COALESCE((SELECT COUNT(*) FROM public.attendance_condonations ad
                  JOIN public.student_details sd
                    ON sd.user_id = ad.student_id
                   AND sd.department = c.department_id
                   AND sd.year = c.year
                   AND sd.section = c.section
                 WHERE ad.status IN ('PENDING_HOD','PENDING_CAC')
                   AND ad.absence_from <= $2
                   AND ad.absence_to   >= $2), 0) AS open_disputes,
       COALESCE((SELECT COUNT(DISTINCT lr.student_id)
                   FROM public.leave_requests lr
                  WHERE lr.status IN ('GATE_ISSUED','PARENT_ACKNOWLEDGED','WARDEN_APPROVED')
                    AND lr.from_ts::date <= $2 AND lr.to_ts::date >= $2
                    AND EXISTS (SELECT 1 FROM public.student_details sd
                                 WHERE sd.user_id = lr.student_id
                                   AND sd.class_id = m.class_id), 0) AS leave_covered_absences
       FROM public.class_session_markers m
       JOIN public.classes c ON c.id = m.class_id ${deptClause}
       LEFT JOIN public.class_periods cp ON cp.class_id = m.class_id AND cp.period_no = m.period_no AND cp.day_of_week = m.day_of_week
       LEFT JOIN public.users u ON u.id = cp.faculty_id
      WHERE m.session_date = $2
        AND m.confirmation_state IS NOT NULL
      ORDER BY m.start_time ASC`,
    params,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as SessionRow[] }; });

  return ok({
    date: today,
    department: auth.departmentId ?? null,
    sessions: rows,
    live: rows.filter((r) => r.status === "live").length,
    ended: rows.filter((r) => r.status === "ended").length,
    openDisputes: rows.reduce((s, r) => s + r.open_disputes, 0),
    leaveCovered: rows.reduce((s, r) => s + r.leave_covered_absences, 0),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/attendance-sessions",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "hod_attendance_sessions", maxRequests: 60 },
});

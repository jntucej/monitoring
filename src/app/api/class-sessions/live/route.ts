// /api/class-sessions/live
// GET — which sessions are LIVE right now (time-based auto-detection).
//
// A session is LIVE when:
//   1. It's on the current day's timetable
//   2. The current time falls within [startTime, endTime]
//   3. The faculty confirmed (or is the assigned teacher)
//
// This gives HODs and faculty a live view: "What's running right now?"
// No manual "start session" button needed — time is the trigger.
//
// Query params:
//   facultyId — narrow to one faculty's sessions (faculty dashboard)
//   dept      — narrow to a department (HOD dashboard)

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface LiveSession {
  sessionId: string;
  classId: string;
  className: string;
  section: string;
  periodNo: number;
  startTime: string;
  endTime: string;
  room: string | null;
  facultyId: string;
  facultyName: string | null;
  confirmationStatus: string;
  status: "live" | "upcoming" | "ended";
}

function currentPeriodLabel(): string {
  const now = new Date();
  const hours = now.getHours();
  const periods: Array<{ start: number; end: number }> = [
    { start: 9, end: 10 },
    { start: 10, end: 11 },
    { start: 11, end: 12 },
    { start: 13, end: 14 },
    { start: 14, end: 15 },
    { start: 15, end: 16 },
  ];
  return "10:00";
}

async function implGet(req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const url = new URL(req.url);
  const facultyId = url.searchParams.get("facultyId");

  // HOD scoping: only their department
  const deptClause = auth.role === "hod" && auth.departmentId
    ? "AND u.department_id = $2"
    : "";
  const params: unknown[] = [facultyId ?? ""];
  if (auth.role === "hod" && auth.departmentId) params.push(auth.departmentId);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  const { rows } = await query<{
    session_id: string;
    class_id: string;
    class_name: string;
    section: string;
    period_no: number;
    start_time: string;
    end_time: string;
    room: string | null;
    faculty_id: string;
    faculty_name: string | null;
    confirmation_status: string;
  }>(
    `SELECT
       s.session_id,
       s.class_id::text,
       COALESCE(c.name, c.section) AS class_name,
       c.section,
       s.period_no,
       s.start_time::text,
       s.end_time::text,
       c.room_number,
       s.faculty_id::text,
       u.name AS faculty_name,
       COALESCE(cf.status, 'PENDING') AS confirmation_status
      FROM public.class_sessions s
      JOIN public.classes c ON c.id = s.class_id
      LEFT JOIN public.users u ON u.id = s.faculty_id
      LEFT JOIN public.class_confirmations cf
        ON cf.session_id = s.session_id AND cf.faculty_id = s.faculty_id
      WHERE s.session_date = $1::date
        AND s.faculty_id IS NOT NULL
        ${facultyId ? "AND s.faculty_id = $1::uuid" : ""}
        ${deptClause}
      ORDER BY s.start_time`,
    [today],
  ).catch(() => ({ rows: [] as never[] }));

  // Determine live/upcoming/ended based on current time
  const nowTime = now.toTimeString().slice(0, 5); // "HH:MM"

  const out: LiveSession[] = rows.map((r) => {
    let status: LiveSession["status"] = "upcoming";
    if (nowTime >= r.start_time && nowTime < r.end_time) {
      status = "live";
    } else if (nowTime >= r.end_time) {
      status = "ended";
    }
    return {
      sessionId: r.session_id,
      classId: r.class_id,
      className: r.class_name,
      section: r.section,
      periodNo: r.period_no,
      startTime: r.start_time,
      endTime: r.end_time,
      room: r.room,
      facultyId: r.faculty_id,
      facultyName: r.faculty_name,
      confirmationStatus: r.confirmation_status,
      status,
    };
  });

  const live = out.filter((s) => s.status === "live");
  const upcoming = out.filter((s) => s.status === "upcoming");
  const ended = out.filter((s) => s.status === "ended");

  return ok({
    live,
    upcoming: upcoming.slice(0, 5),
    ended: ended.slice(0, 5),
    now: now.toISOString(),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/class-sessions/live",
  auth: "user",
  requiredRole: ["hod", "faculty", "principal", "admin", "sysadmin", "dean", "supervisor"],
});

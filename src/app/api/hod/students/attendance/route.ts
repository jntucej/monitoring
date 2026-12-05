// /api/hod/students/attendance
// GET — HOD view of every student in their department with REAL attendance:
//   • today's status (present / absent / late / none-recorded)
//   • 30-day attendance rate (present / absent / late counts)
//   • class coordinates (year, section) + residential status
//
// Query params:
//   year    — filter to a single academic year (optional)
//   section — filter to a single section (optional)
//   search  — fuzzy match on name / roll (optional)
//
// This replaces the old index-modulo "fake" status distribution on the
// HOD student directory. Every number here comes from attendance_records.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface StudentAttendanceRow {
  id: string;
  name: string;
  roll: string;
  department: string | null;
  year: number | null;
  section: string | null;
  hostel_block: string | null;
  room_number: string | null;
  present: number;
  absent: number;
  late: number;
  total_classes: number;
  attendance_rate: number | null;
  today_status: string | null;
}

type TodayStatus = "present" | "absent" | "late" | "none";

function normalizeToday(status: string | null): TodayStatus {
  const s = (status ?? "").toLowerCase();
  if (s === "present") return "present";
  if (s === "absent") return "absent";
  if (s === "late" || s === "delayed") return "late";
  return "none";
}

function riskLevel(rate: number | null): "ok" | "warn" | "critical" {
  if (rate == null) return "ok";
  if (rate < 60) return "critical";
  if (rate < 75) return "warn";
  return "ok";
}

async function implGet(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  const url = new URL(req.url);
  const yearParam = url.searchParams.get("year");
  const sectionParam = url.searchParams.get("section");
  const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";

  const isPrivileged = ["admin", "sysadmin"].includes(auth.role);
  const deptId = auth.departmentId ?? "";

  const params: unknown[] = [];
  const filters: string[] = ["u.role = 'student'", "u.status = 'ACTIVE'"];

  if (!isPrivileged) {
    params.push(deptId);
    filters.push(`u.department_id = $${params.length}`);
  }
  if (yearParam && yearParam !== "all") {
    params.push(Number(yearParam));
    filters.push(`sd.year = $${params.length}`);
  }
  if (sectionParam && sectionParam !== "all") {
    params.push(sectionParam);
    filters.push(`sd.section = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    filters.push(
      `(lower(u.name) LIKE $${params.length} OR COALESCE(sd.roll, u.unique_id, '') ILIKE $${params.length})`,
    );
  }

  const sql = `
    SELECT
      u.id,
      u.name,
      COALESCE(sd.roll, u.unique_id, u.email) AS roll,
      u.department_id AS department,
      sd.year,
      sd.section,
      sd.hostel_block,
      sd.room_number,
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
    WHERE ${filters.join(" AND ")}
    ORDER BY sd.year NULLS LAST, sd.section, u.name
    LIMIT 500
  `;

  const { rows } = await query<StudentAttendanceRow>(sql, params).catch(() => ({
    rows: [] as StudentAttendanceRow[],
  }));

  const students = rows.map((r) => ({
    id: r.id,
    name: r.name,
    roll: r.roll,
    department: r.department,
    year: r.year,
    section: r.section,
    hostelBlock: r.hostel_block,
    roomNumber: r.room_number,
    present: r.present,
    absent: r.absent,
    late: r.late,
    totalClasses: r.total_classes,
    attendanceRate: r.attendance_rate,
    todayStatus: normalizeToday(r.today_status),
    riskLevel: riskLevel(r.attendance_rate),
  }));

  const summary = {
    total: students.length,
    present: students.filter((s) => s.todayStatus === "present").length,
    absent: students.filter((s) => s.todayStatus === "absent").length,
    late: students.filter((s) => s.todayStatus === "late").length,
    notMarked: students.filter((s) => s.todayStatus === "none").length,
    atRisk: students.filter((s) => s.riskLevel !== "ok").length,
    averageRate:
      students.length > 0
        ? Number(
            (
              students.reduce((acc, s) => acc + (s.attendanceRate ?? 0), 0) /
              students.filter((s) => s.attendanceRate != null).length || 0
            ).toFixed(1),
          )
        : null,
  };

  return ok({ students, summary });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/students/attendance",
  auth: "user",
  requiredRole: ["hod", "dean", "principal", "vice_principal", "supervisor", "admin", "sysadmin"],
});

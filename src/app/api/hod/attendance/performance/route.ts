// /api/hod/attendance/performance
// GET — HOD view of individual member performance (attendance + metrics)
// for all faculty/students in their department.
//
// Query params:
//   role       — "faculty" | "student" (default "student")
//   search     — fuzzy match on name/roll
//   sortBy     — "attendance" | "performance" (default "attendance")

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface MemberPerf {
  id: string;
  name: string;
  roll: string;
  role: string;
  department: string | null;
  year?: number | null;
  section?: string | null;
  totalClasses: number;
  present: number;
  absent: number;
  late: number;
  attendanceRate: number | null;
  avgReviewRating: number | null;
  reviewCount: number;
  status: string;
}

async function implGet(req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const deptId = auth.departmentId ?? "";
  const url = new URL(req.url);
  const role = (url.searchParams.get("role") ?? "student").toLowerCase();
  const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";
  const sortBy = url.searchParams.get("sortBy") ?? "attendance";

  // Scope: HOD sees their department; admin sees all.
  const scopeClause = auth.role === "admin" || auth.role === "sysadmin"
    ? ""
    : `AND u.department_id = $1`;
  const scopeParams: unknown[] = [];
  if (scopeClause) scopeParams.push(deptId);

  const sql = `
    SELECT
      u.id,
      u.name,
      COALESCE(u.unique_id, u.email) AS roll,
      u.role,
      u.department_id AS department,
      u.status,
      sd.year,
      sd.section,
      -- Attendance aggregates
      COALESCE(a.present, 0)::int AS present,
      COALESCE(a.absent, 0)::int AS absent,
      COALESCE(a.late, 0)::int AS late,
      (COALESCE(a.present, 0) + COALESCE(a.absent, 0) + COALESCE(a.late, 0))::int AS totalClasses,
      CASE
        WHEN (COALESCE(a.present, 0) + COALESCE(a.absent, 0) + COALESCE(a.late, 0)) > 0
        THEN ROUND(100.0 * COALESCE(a.present, 0) /
              (COALESCE(a.present, 0) + COALESCE(a.absent, 0) + COALESCE(a.late, 0)), 1)
        ELSE NULL
      END::float AS attendanceRate,
      -- Review rating (for faculty)
      COALESCE(r.avg_rating, 0)::float AS avgReviewRating,
      COALESCE(r.review_count, 0)::int AS reviewCount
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
      SELECT
        ROUND(AVG(cr.rating), 1) AS avg_rating,
        COUNT(*) AS review_count
      FROM public.class_session_reviews cr
      WHERE cr.faculty_id = u.id
    ) r ON u.role = 'faculty'
    WHERE u.role IN ('faculty', 'student', 'staff')
      AND u.status IN ('ACTIVE', 'SUSPENDED')
      ${search ? "AND (lower(u.name) ILIKE $${scopeParams.length + 1} OR COALESCE(u.unique_id,'') ILIKE $${scopeParams.length + 1})" : ""}
      ${scopeClause}
    ORDER BY ${sortBy === "performance" ? "r.avg_rating DESC NULLS LAST" : "attendanceRate ASC NULLS LAST"}
    LIMIT 100
  `;

  const finalParams = search ? [...scopeParams, `%${search}%`] : scopeParams;
  const { rows } = await query<MemberPerf>(sql, finalParams)
    .catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as MemberPerf[] }; });

  return ok({
    role,
    deptId,
    count: rows.length,
    members: rows.map((r) => ({
      id: r.id,
      name: r.name,
      roll: r.roll,
      role: r.role,
      department: r.department,
      year: r.year,
      section: r.section,
      totalClasses: r.totalClasses,
      present: r.present,
      absent: r.absent,
      late: r.late,
      attendanceRate: r.attendanceRate,
      avgReviewRating: r.role === "faculty" ? r.avgReviewRating : null,
      reviewCount: r.role === "faculty" ? r.reviewCount : 0,
      status: r.status,
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/attendance/performance",
  auth: "user",
  requiredRole: ["hod", "dean", "principal", "vice_principal", "supervisor", "admin", "sysadmin"],
});

// /api/students/[id]/attendance
// GET — 30-day attendance aggregate for ONE student.
//
// Role-agnostic: any professional surface (HOD, faculty, warden, admin) that
// can open the shared student detail page can read this. The previous detail
// page reused /api/student/attendance, which returns the *logged-in* user's
// attendance — wrong when a professional is inspecting another student.
//
// Real source: public.attendance_records.status (uppercase 'PRESENT'/'ABSENT'
// in seeds; some writers use lowercase, so we normalise with LOWER()).

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface AttendanceAggRow {
  present: number;
  absent: number;
  late: number;
  total: number;
}

function getStudentId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // .../students/<id>/attendance → <id>
  return decodeURIComponent(segments[segments.length - 2] ?? "");
}

async function implGet(
  req: NextRequest,
  _ctx: ApiChainContext<unknown, AuthContext>,
) {
  const studentId = getStudentId(req);
  if (!studentId) return fail("BAD_REQUEST", "Missing student id", 400);

  const { rows } = await query<AttendanceAggRow>(
    `SELECT
       COUNT(*) FILTER (WHERE LOWER(ar.status) = 'present')::int AS present,
       COUNT(*) FILTER (WHERE LOWER(ar.status) = 'absent')::int AS absent,
       COUNT(*) FILTER (WHERE LOWER(ar.status) IN ('late', 'delayed'))::int AS late,
       COUNT(*)::int AS total
     FROM public.attendance_records ar
     WHERE ar.person_id = $1
       AND ar.date >= CURRENT_DATE - interval '30 days'`,
    [studentId],
  ).catch(() => ({ rows: [{ present: 0, absent: 0, late: 0, total: 0 }] }));

  const agg = rows[0] ?? { present: 0, absent: 0, late: 0, total: 0 };
  const attendanceRate =
    agg.total > 0 ? Number(((agg.present / agg.total) * 100).toFixed(1)) : null;

  return ok({
    studentId,
    totalClasses: agg.total,
    presentClasses: agg.present,
    absentClasses: agg.absent,
    lateClasses: agg.late,
    attendanceRate,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/students/[id]/attendance",
  auth: "user",
  requiredRole: [
    "hod",
    "dean",
    "principal",
    "vice_principal",
    "supervisor",
    "deputy_warden",
    "hostel_manager",
    "admin",
    "sysadmin",
    "faculty",
    "staff",
    "caretaker",
  ],
});

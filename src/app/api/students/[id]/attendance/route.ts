// /api/students/[id]/attendance
// GET — 30-day attendance aggregate for ONE student.
//
// Role-agnostic: any professional surface (HOD, faculty, warden, admin) that
// can open the shared student detail page can read this. The previous detail
// page reused /api/student/attendance, which returns the *logged-in* user's
// attendance — wrong when a professional is inspecting another student.
//
// Real source: public.attendance_records.status (mixed dialect; normalised
// with LOWER()). Calculation policy is the shared honest profile policy
// (src/lib/attendance/profile-policy.ts): pending/not_scheduled rows are
// excluded from the denominator, 'excused' is its own category, and zero
// conducted sessions yields attendanceRate=null + dataStatus='no_data'
// (never a fabricated 0% or 100%). A failed source query yields
// dataStatus='unavailable' (integration outage ≠ missing data).

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import {
  computeAttendanceAggregate,
  attendanceOnTrack,
} from "@/lib/attendance/profile-policy";
import type { AuthContext } from "@/lib/authContext";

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

  let rows: Array<{ status: string | null }> | null = null;
  try {
    const res = await query<{ status: string | null }>(
      `SELECT status
         FROM public.attendance_records
        WHERE person_id = $1::uuid
          AND date >= CURRENT_DATE - INTERVAL '30 days'`,
      [studentId],
    );
    rows = res.rows ?? [];
  } catch {
    rows = null; // source failed: report unavailable, never an empty 0%.
  }

  if (rows === null) {
    return ok({
      studentId,
      totalClasses: 0,
      presentClasses: 0,
      absentClasses: 0,
      lateClasses: 0,
      excusedClasses: 0,
      attendanceRate: null,
      onTrack: null,
      dataStatus: "unavailable",
    });
  }

  const agg = computeAttendanceAggregate(rows);
  // On-Track against the configured eligibility threshold; the threshold
  // config is read best-effort (default 75 mirrors loadPolicyConfig).
  let eligibleMinPct = 75;
  try {
    const cfg = await query<{ min_attendance_pct: string }>(
      `SELECT min_attendance_pct FROM public.config_exam_eligibility_rules ORDER BY id LIMIT 1`,
    );
    const v = Number(cfg.rows[0]?.min_attendance_pct);
    if (Number.isFinite(v) && v > 0) eligibleMinPct = v;
  } catch {
    // keep default
  }

  return ok({
    studentId,
    totalClasses: agg.total,
    presentClasses: agg.present,
    absentClasses: agg.absent,
    lateClasses: agg.late,
    excusedClasses: agg.excused,
    attendanceRate: agg.pct,
    onTrack: attendanceOnTrack(agg, eligibleMinPct),
    dataStatus: agg.dataStatus,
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

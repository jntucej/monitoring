// GET /api/hod/leaves — hostel leave requests that need warden action, or
// are already in the chain, for the HOD's department.
//
// The HOD is NOT in the warden→parent→gate approval chain (the warden is),
// but needs visibility: (a) hostel students in their department who are
// away on approved leave today (why they're absent), (b) requests stuck in
// DRAFT/WARDEN_APPROVED that are blocking gate issuance.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface LeaveRow {
  id: string;
  student_name: string;
  roll: string | null;
  hostel_block: string | null;
  department_id: string | null;
  from_ts: string;
  to_ts: string;
  status: string;
  reason: string;
  reason_type: string | null;
  active_today: boolean;
  created_at: string;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD-only", 403);
  }

  const today = new Date().toISOString().slice(0, 10);
  const deptFilter = auth.role === "hod" ? auth.departmentId : null;
  if (!deptFilter) return ok({ items: [], total: 0 });

  const { rows } = await query<LeaveRow>(
    `SELECT
       lr.id::text,
       u.name AS student_name,
       sd.roll,
       lr.hostel_block,
       u.department_id,
       to_char(lr.from_ts, 'YYYY-MM-DD HH24:MI') AS from_ts,
       to_char(lr.to_ts,   'YYYY-MM-DD HH24:MI') AS to_ts,
       lr.status,
       lr.reason,
       lr.reason_type,
       (lr.from_ts::date <= $1::date AND lr.to_ts::date >= $1::date) AS active_today,
       to_char(lr.created_at, 'YYYY-MM-DD HH24:MI') AS created_at
      FROM public.leave_requests lr
      JOIN public.users u ON u.id = lr.student_id
      LEFT JOIN public.student_details sd ON sd.user_id = u.id
     WHERE u.department_id = $2
       AND u.role = 'student'
     ORDER BY lr.from_ts DESC
     LIMIT 100`,
    [today, deptFilter],
  );

  const items = rows
    .filter((r) => r.status !== "REJECTED")
    .map((r) => ({
      ...r,
      needsAction:
        r.status === "DRAFT" || r.status === "WARDEN_APPROVED" || r.status === "PARENT_ACKNOWLEDGED",
    }));

  return ok({
    items,
    total: items.length,
    activeToday: items.filter((i) => i.active_today && i.status !== "REJECTED").length,
    needsAction: items.filter((i) => i.needsAction).length,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/leaves",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin"],
});

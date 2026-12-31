// GET /api/principal/staff/[id]
// Per-staff/faculty record for the Principal profile surface.
// users + employee_details + department, null-tolerant.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface StaffRecordRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  unique_id: string | null;
  status: string;
  role: string | null;
  department_id: string | null;
  employee_id: string | null;
  designation: string | null;
  staff_category: string | null;
  is_hod: boolean;
  joining_date: string | null;
  dept_name: string | null;
}

async function implGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const segs = req.nextUrl.pathname.split("/").filter(Boolean);
  const staffId = decodeURIComponent(segs[segs.length - 1] ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(staffId)) return fail("VALIDATION_ERROR", "staffId required", 400);

  const { rows } = await query<StaffRecordRow>(
    `SELECT u.id, u.name, u.email, u.phone, u.unique_id, u.status, u.role,
            u.department_id,
            ed.employee_id, ed.designation, ed.staff_category,
            ed.is_hod, ed.joining_date,
            d.name AS dept_name
       FROM public.users u
       LEFT JOIN public.employee_details ed ON ed.user_id = u.id
       LEFT JOIN public.departments d ON d.code = u.department_id
      WHERE u.id = $1::uuid
      LIMIT 1`,
    [staffId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as StaffRecordRow[] }); });

  const r = rows[0];
  if (!r) return fail("NOT_FOUND", "Staff/faculty record not found", 404);

  return ok({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone ?? undefined,
    uniqueId: r.unique_id ?? undefined,
    employeeId: r.employee_id ?? undefined,
    designation: r.designation,
    staffCategory: r.staff_category,
    isHod: r.is_hod,
    role: r.role,
    status: r.status,
    joiningDate: r.joining_date,
    department: r.dept_name,
  });
}

export const GET = withApiChain(implGet, {
  route: "professional roles viewing a single staff/faculty record",
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin", "hod", "dean", "supervisor"],
});

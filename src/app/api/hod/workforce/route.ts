// GET /api/hod/workforce
//
// Department-scoped workforce roster for the HOD dashboard. Everyone whose
// `users.department_id` matches the HOD's own department — faculty, staff,
// security and workers — grouped by category, with today's first-in/last-out
// and full movement record.
//
// This is the "staff/faculty under this branch fall under this HOD" view. It
// reuses the shared workforce loader so the numbers match the admin ledger.
//
// Authorization:
//   - hod        → always scoped to auth.departmentId (the query param is
//                  ignored; an HOD can never read another department).
//   - admin / sysadmin / principal / vice_principal → may pass ?department=
//                  to inspect a specific department; without it they get an
//                  empty result rather than a campus-wide dump (this route is
//                  department-shaped).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import { getIstDateString } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";
import {
  CATEGORY_ROLES,
  loadWorkforceAttendance,
  type WorkforceCategory,
} from "@/lib/workforce/attendance";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const CATEGORY_LABEL: Record<WorkforceCategory, string> = {
  faculty: "Faculty",
  staff: "Staff",
  security: "Security",
  worker: "Workers",
};

const CATEGORY_ORDER: WorkforceCategory[] = ["faculty", "staff", "security", "worker"];

const OVERSIGHT_ROLES = ["admin", "sysadmin", "principal", "vice_principal"];

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const dateParam = sp.get("date") ?? "";
  const date = DATE_RE.test(dateParam) ? dateParam : getIstDateString();

  const isOversight = OVERSIGHT_ROLES.includes(auth.role);
  const departmentId = isOversight
    ? sp.get("department") ?? null
    : auth.departmentId ?? null;

  if (!departmentId) {
    return ok({
      department: null,
      date,
      summary: {
        total: 0,
        present: 0,
        onCampus: 0,
        left: 0,
        absent: 0,
        late: 0,
        movements: 0,
        byCategory: { faculty: 0, staff: 0, security: 0, worker: 0 },
      },
      categories: [],
      byStaffCategory: {},
    });
  }

  const deptRes = await query<{ code: string; name: string | null; short_name: string | null }>(
    `SELECT code, name, short_name FROM public.departments WHERE code = $1 LIMIT 1`,
    [departmentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string | null; short_name: string | null }[] }; });
  const deptRow = deptRes.rows[0];

  const { people, summary } = await loadWorkforceAttendance({
    roles: CATEGORY_ROLES.faculty
      .concat(CATEGORY_ROLES.staff, CATEGORY_ROLES.security, CATEGORY_ROLES.worker),
    date,
    departmentId,
  });

  const categories = CATEGORY_ORDER.map((key) => {
    const members = people.filter((p) => p.category === key);
    return {
      key,
      label: CATEGORY_LABEL[key],
      count: members.length,
      onCampus: members.filter((p) => p.status === "on_campus").length,
      absent: members.filter((p) => p.status === "absent").length,
      late: members.filter((p) => p.late).length,
      people: members,
    };
  });

  // Staff sub-categorisation (teaching / office / support / security / …),
  // derived from employee_details.staff_category. Only staff rows have it.
  const byStaffCategory: Record<string, number> = {};
  for (const p of people) {
    if (p.category !== "staff") continue;
    const key = p.staffCategory ?? "unclassified";
    byStaffCategory[key] = (byStaffCategory[key] ?? 0) + 1;
  }

  return ok({
    department: deptRow
      ? { id: departmentId, code: deptRow.code, name: deptRow.short_name || deptRow.name || deptRow.code }
      : { id: departmentId, code: departmentId, name: departmentId.toUpperCase() },
    date,
    summary,
    categories,
    byStaffCategory,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/workforce",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin", "principal", "vice_principal"],
  rateLimit: { keyPrefix: "hod-workforce", maxRequests: 120, windowMs: 60_000 },
});

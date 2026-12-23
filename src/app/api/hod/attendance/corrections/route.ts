import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface CorrectionRow {
  id: string;
  person_id: string;
  student_name: string | null;
  student_roll: string | null;
  date: string;
  reason: string;
  evidence: string | null;
  status: string;
  resolution: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

async function implGet(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD/admin only", 403);
  }
  const isPrivileged = ["admin", "sysadmin"].includes(auth.role);
  const deptId = auth.departmentId ?? "";
  const statusFilter = req.nextUrl.searchParams.get("status");
  const params: unknown[] = [];
  const filters: string[] = [];
  if (!isPrivileged) {
    params.push(deptId);
    filters.push(`u.department_id = $${params.length}`);
  }
  if (statusFilter && statusFilter !== "all") {
    params.push(statusFilter.toUpperCase());
    filters.push(`ad.status = $${params.length}`);
  }
  const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
  const sql = `
    SELECT
      ad.id,
      ad.person_id,
      u.name AS student_name,
      COALESCE(sd.roll, u.unique_id, u.email) AS student_roll,
      ad.date,
      ad.reason,
      ad.evidence,
      ad.status,
      ad.resolution,
      ad.resolved_by,
      ad.resolved_at,
      ad.created_at
    FROM public.attendance_disputes ad
    JOIN public.users u ON u.id = ad.person_id
    LEFT JOIN public.student_details sd ON sd.user_id = u.id
    ${whereClause}
    ORDER BY ad.created_at DESC
    LIMIT 100
  `;
  try {
    const { rows } = await query<CorrectionRow>(sql, params);
    return ok({ corrections: rows });
  } catch (e) {
    return fail("DB_ERROR", e instanceof Error ? e.message : "query failed", 500);
  }
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/attendance/corrections",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "hod-att-corr-get", maxRequests: 30, windowMs: 60_000 },
});

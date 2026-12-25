// /api/tpo/eligibility/students/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const driveId = req.nextUrl.searchParams.get("drive_id");
  const status = req.nextUrl.searchParams.get("status");
  const branch = req.nextUrl.searchParams.get("branch");
  const batch = req.nextUrl.searchParams.get("batch");
  const page = Math.max(1, parseInt(req.nextUrl.searchParams.get("page") ?? "1", 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(req.nextUrl.searchParams.get("page_size") ?? "50", 10)));
  const offset = (page - 1) * pageSize;
  if (!driveId) return fail("VALIDATION_ERROR", "drive_id required", 400);

  const conditions: string[] = ["e.drive_id = $1"];
  const params: unknown[] = [driveId];
  let i = 2;
  if (status && status !== "ALL") { conditions.push(`e.status = $${i}`); params.push(status); i++; }
  if (branch) { conditions.push(`sd.branch = $${i}`); params.push(branch); i++; }
  if (batch) { conditions.push(`sd.graduation_year = $${i}`); params.push(Number(batch)); i++; }

  const result = await query(
    `SELECT COUNT(*) OVER() AS total_count, e.id, e.student_id, e.status, e.failure_reasons, e.evaluated_at::text, e.rule_results,
            u.name, sd.roll, sd.branch, sd.graduation_year, sd.cgpa, sd.active_backlogs, sd.cleared_backlogs
       FROM public.tpo_eligibility_evaluations e
       JOIN public.users u ON u.id = e.student_id
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE ${conditions.join(" AND ")}
      ORDER BY sd.branch, sd.roll
      LIMIT $${i} OFFSET $${i + 1}`,
    [...params, pageSize, offset]
  );
  const total = result.rows.length > 0 ? Number(result.rows[0].total_count) : 0;
  return ok({ evaluations: result.rows, count: result.rows.length, total, page, page_size: pageSize });
}

export const GET = withApiChain(implGet, {
  route: "/api/tpo/eligibility/students",
  auth: "user",
  requiredRole: ["tpo", "tpo", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-elig-students", maxRequests: 60, windowMs: 60_000 },
});
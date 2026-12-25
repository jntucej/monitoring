// /api/tpo/eligibility/student/[id]/route.ts
// Individual inspection: full evaluation detail + source data for evidence.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const id = req.nextUrl.pathname.split("/").filter(Boolean).pop();
  if (!id) return new Response(JSON.stringify({ success: false, error: "VALIDATION_ERROR" }), { status: 400 });
  const { rows } = await query(
    `SELECT e.id, e.drive_id, e.student_id, e.status, e.rule_results, e.failure_reasons, e.evaluated_at::text, e.rule_set_id,
            u.name, sd.roll, sd.department, sd.branch, sd.graduation_year, sd.cgpa,
            sd.active_backlogs, sd.cleared_backlogs, sd.lifecycle_status, sd.academic_status,
            rs.version AS rule_version
       FROM public.tpo_eligibility_evaluations e
       JOIN public.users u ON u.id = e.student_id
       JOIN public.student_details sd ON sd.user_id = u.id
       JOIN public.tpo_eligibility_rule_sets rs ON rs.id = e.rule_set_id
      WHERE e.id = $1`,
    [id]
  );
  if (rows.length === 0) return new Response(JSON.stringify({ success: false, error: "NOT_FOUND" }), { status: 404 });
  return ok({ evaluation: rows[0] });
}

export const GET = withApiChain(implGet, { route: "/api/tpo/eligibility/student/[id]", auth: "user", requiredRole: ["tpo", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-elig-student", maxRequests: 60, windowMs: 60_000 } });

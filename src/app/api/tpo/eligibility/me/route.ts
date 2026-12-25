// /api/tpo/eligibility/me/route.ts
// Returns the authenticated student's own eligibility for a drive.
// Never returns other students' records.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const driveId = req.nextUrl.searchParams.get("drive_id");
  if (!driveId) return fail("VALIDATION_ERROR", "drive_id required", 400);
  const { rows } = await query(
    `SELECT e.id, e.status, e.failure_reasons, e.rule_results, e.evaluated_at::text
       FROM public.tpo_eligibility_evaluations e
      WHERE e.drive_id = $1 AND e.student_id = $2`,
    [driveId, (ctx as any).auth.userId]
  );
  if (rows.length === 0) return fail("NOT_FOUND", "No eligibility evaluation for this drive", 404);
  return ok({ evaluation: rows[0] });
}

export const GET = withApiChain(implGet, {
  route: "/api/tpo/eligibility/me",
  auth: "user",
  requiredRole: ["student", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-elig-me", maxRequests: 60, windowMs: 60000 },
});

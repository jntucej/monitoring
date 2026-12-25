import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const { student_id, graduation_year } = body || {};
  if (!student_id) return fail("VALIDATION_ERROR", "student_id required", 400);
  const sd = await query<{ user_id: string }>(`SELECT user_id FROM public.student_details WHERE user_id = $1`, [student_id]);
  if (sd.rows.length === 0) return fail("NOT_FOUND", "student not found", 404);
  await query(
    `UPDATE public.student_details SET lifecycle_status = 'ALUMNI', alumni_since = NOW(), graduation_year = COALESCE($2, graduation_year) WHERE user_id = $1`,
    [student_id, graduation_year ?? null]
  );
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_alumni_transition", resource: "student_details", resourceId: student_id, afterState: { lifecycle_status: "ALUMNI", graduation_year } });
  return ok({ student_id, lifecycle_status: "ALUMNI" });
}

export const POST = withApiChain(implPost, { route: "/api/tpo/alumni/transition", auth: "user", requiredRole: ["tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-alumni", maxRequests: 20, windowMs: 60_000 } });

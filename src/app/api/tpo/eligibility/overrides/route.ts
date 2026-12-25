// /api/tpo/eligibility/overrides/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const { evaluation_id, new_status, reason } = body || {};
  if (!evaluation_id || !new_status) return fail("VALIDATION_ERROR", "evaluation_id and new_status required", 400);
  if (!["ELIGIBLE", "NOT_ELIGIBLE", "REVIEW_REQUIRED", "DATA_UNAVAILABLE"].includes(new_status)) return fail("VALIDATION_ERROR", "invalid status", 400);

  const ev = await query<{ status: string; student_id: string }>(`SELECT status, student_id FROM public.tpo_eligibility_evaluations WHERE id = $1`, [evaluation_id]);
  if (ev.rows.length === 0) return fail("NOT_FOUND", "evaluation not found", 404);

  await query(`INSERT INTO public.tpo_eligibility_overrides (evaluation_id, overridden_by, previous_status, new_status, reason) VALUES ($1,$2,$3,$4,$5)`, [evaluation_id, auth.userId, ev.rows[0].status, new_status, reason ?? "manual override"]);
  await query(`UPDATE public.tpo_eligibility_evaluations SET status = $1 WHERE id = $2`, [new_status, evaluation_id]);
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_eligibility_override", resource: "tpo_eligibility_evaluations", resourceId: evaluation_id, beforeState: { status: ev.rows[0].status }, afterState: { status: new_status, reason } });
  return ok({ evaluation_id, previous_status: ev.rows[0].status, new_status });
}

export const POST = withApiChain(implPost, { route: "/api/tpo/eligibility/overrides", auth: "user", requiredRole: ["tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-override", maxRequests: 20, windowMs: 60000 } });

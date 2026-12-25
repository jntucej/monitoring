import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const driveId = body?.drive_id;
  const decision = body?.decision;
  const reason = body?.reason ?? null;
  if (!driveId || !decision) return fail("VALIDATION_ERROR", "drive_id and decision required", 400);
  if (!["APPROVE", "REJECT"].includes(decision)) return fail("VALIDATION_ERROR", "decision must be APPROVE or REJECT", 400);

  const d = await query<{ status: string }>(`SELECT status FROM public.tpo_placement_drives WHERE id = $1`, [driveId]);
  if (d.rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);

  await query(`INSERT INTO public.tpo_approvals (drive_id, approver_id, decision, reason) VALUES ($1,$2,$3,$4)`, [driveId, auth.userId, decision, reason]);
  const newStatus = decision === "APPROVE" ? "APPROVED" : "DRAFT";
  await query(`UPDATE public.tpo_placement_drives SET status = $1, approved_by = $2, approved_at = NOW(), updated_at = NOW() WHERE id = $3`, [newStatus, auth.userId, driveId]);
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: `tpo_drive_${decision.toLowerCase()}`, resource: "tpo_placement_drives", resourceId: driveId, beforeState: { status: d.rows[0].status }, afterState: { status: newStatus, reason } });
  return ok({ drive_id: driveId, status: newStatus });
}

export const POST = withApiChain(implPost, {
  route: "/api/tpo/approve",
  auth: "user",
  requiredRole: ["tpo", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-approve", maxRequests: 20, windowMs: 60_000 },
});

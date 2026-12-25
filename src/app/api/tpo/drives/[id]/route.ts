// /api/tpo/drives/[id]/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const id = req.nextUrl.pathname.split("/").pop();
  if (!id) return fail("VALIDATION_ERROR", "drive id required", 400);
  const isStudent = (ctx as { auth: AuthContext }).auth.role === "student";
  const q = isStudent
    ? `SELECT d.*, c.name AS company_name FROM public.tpo_placement_drives d JOIN public.tpo_companies c ON c.id = d.company_id WHERE d.id = $1 AND d.status = 'PUBLISHED'`
    : `SELECT d.*, c.name AS company_name FROM public.tpo_placement_drives d JOIN public.tpo_companies c ON c.id = d.company_id WHERE d.id = $1`;
  const { rows } = await query(q, [id]);
  if (rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);
  return ok({ drive: rows[0] });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const id = req.nextUrl.pathname.split("/").pop();
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const { status } = body || {};
  if (!id) return fail("VALIDATION_ERROR", "drive id required", 400);
  const d = await query<{ status: string }>(`SELECT status FROM public.tpo_placement_drives WHERE id = $1`, [id]);
  if (d.rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);
  await query(`UPDATE public.tpo_placement_drives SET status = $1, updated_at = NOW() WHERE id = $2`, [status, id]);
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_drive_update", resource: "tpo_placement_drives", resourceId: id, beforeState: { status: d.rows[0].status }, afterState: { status } });
  return ok({ drive_id: id, status });
}

export const GET = withApiChain(implGet, { route: "/api/tpo/drives/[id]", auth: "user", requiredRole: ["tpo", "tpo", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-drive-get", maxRequests: 60, windowMs: 60000 } });
export const POST = withApiChain(implPost, { route: "/api/tpo/drives/[id]", auth: "user", requiredRole: ["tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-drive-update", maxRequests: 20, windowMs: 60000 } });

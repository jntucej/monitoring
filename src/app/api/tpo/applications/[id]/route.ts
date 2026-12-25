// /api/tpo/applications/[id]/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const id = req.nextUrl.pathname.split("/").filter(Boolean).pop();
  if (!id) return fail("VALIDATION_ERROR", "application id required", 400);
  const { rows } = await query(
    `SELECT a.*, d.job_title, d.application_url, d.application_deadline::text AS deadline,
            c.name AS company_name, d.eligible_batches, d.eligible_branches
       FROM public.tpo_applications a
       JOIN public.tpo_placement_drives d ON d.id = a.drive_id
       JOIN public.tpo_companies c ON c.id = d.company_id
      WHERE a.id = $1`,
    [id]
  );
  if (rows.length === 0) return fail("NOT_FOUND", "application not found", 404);
  return ok({ application: rows[0] });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const id = req.nextUrl.pathname.split("/").filter(Boolean).pop();
  const action = body?.action; // "mark_started" | "external_open"
  if (!id) return fail("VALIDATION_ERROR", "application id required", 400);

  if (action === "mark_started") {
    await query(
      `UPDATE public.tpo_applications SET status = CASE WHEN status = 'NOT_APPLIED' THEN 'APPLICATION_STARTED' ELSE status END, updated_at = NOW()
        WHERE id = $1 AND student_id = $2`,
      [id, auth.userId]
    );
    await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_application_started", resource: "tpo_applications", resourceId: id });
    return ok({ updated: true });
  }
  if (action === "external_open") {
    // External link opened. Do NOT mark APPLIED — record the open separately.
    await query(
      `UPDATE public.tpo_applications SET external_link_opened_at = COALESCE(external_link_opened_at, NOW()), updated_at = NOW()
        WHERE id = $1 AND student_id = $2`,
      [id, auth.userId]
    );
    await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_external_link_opened", resource: "tpo_applications", resourceId: id });
    return ok({ external_link_opened_at: true, applied: false });
  }
  return fail("VALIDATION_ERROR", "unknown action", 400);
}

export const GET = withApiChain(implGet, { route: "/api/tpo/applications/[id]", auth: "user", requiredRole: ["student", "tpo", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-app-get-id", maxRequests: 60, windowMs: 60000 } });
export const POST = withApiChain(implPost, { route: "/api/tpo/applications/[id]", auth: "user", requiredRole: ["student", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-app-post-id", maxRequests: 30, windowMs: 60000 } });

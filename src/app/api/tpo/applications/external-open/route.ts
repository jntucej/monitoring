// /api/tpo/applications/external-open/route.ts
// Records that a student opened an external application URL.
// Creates/updates a NOT_APPLIED tracking row and sets external_link_opened_at.
// NEVER marks APPLIED — external applications are submitted on the company site.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const driveId = body?.drive_id;
  if (!driveId) return fail("VALIDATION_ERROR", "drive_id required", 400);

  const d = await query<{ id: string; status: string; application_url: string | null; application_deadline: string | null }>(
    `SELECT id, status, application_url, application_deadline::text FROM public.tpo_placement_drives WHERE id = $1`,
    [driveId]
  );
  if (d.rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);
  const drive = d.rows[0];
  if (drive.status !== "PUBLISHED") return fail("FORBIDDEN", "Drive not published", 403);
  if (!drive.application_url) return fail("VALIDATION_ERROR", "Drive has no external application URL", 400);
  if (drive.application_deadline && new Date(drive.application_deadline) < new Date()) return fail("FORBIDDEN", "Application deadline has passed", 403);

  // Upsert NOT_APPLIED tracking row (never APPLIED)
  const { rows } = await query<{ id: string; status: string; external_link_opened_at: string | null }>(
    `INSERT INTO public.tpo_applications (drive_id, student_id, status, applied_at, external_link_opened_at)
     VALUES ($1,$2,'NOT_APPLIED',NULL,NOW())
     ON CONFLICT (drive_id, student_id) DO UPDATE
       SET external_link_opened_at = COALESCE(public.tpo_applications.external_link_opened_at, NOW()),
           updated_at = NOW()
     RETURNING id, status, external_link_opened_at`,
    [driveId, auth.userId]
  );

  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_external_link_opened", resource: "tpo_applications", resourceId: rows[0].id });
  return ok({ application_id: rows[0].id, status: rows[0].status, external_link_opened_at: true, applied: false });
}

export const POST = withApiChain(implPost, { route: "/api/tpo/applications/external-open", auth: "user", requiredRole: ["student", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-ext-open", maxRequests: 30, windowMs: 60000 } });

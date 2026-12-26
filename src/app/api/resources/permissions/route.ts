import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { z } from "zod";
import { query } from "@/lib/postgres";
import { resolveResourcePermissions } from "@/lib/resource-library/permissions";
import { getSpace } from "@/lib/resource-library/sync";

const InspectSchema = z.object({
  spaceId: z.string().uuid(),
  userId: z.string().uuid(),
});

const OverrideSchema = z.object({
  spaceId: z.string().uuid(),
  userId: z.string().uuid(),
  canView: z.boolean().optional(),
  canUpload: z.boolean().optional(),
  canEdit: z.boolean().optional(),
  canMove: z.boolean().optional(),
  canDelete: z.boolean().optional(),
  canManageStructure: z.boolean().optional(),
  canManagePermissions: z.boolean().optional(),
});

export const GET = withApiChain(async (req: NextRequest, { auth }) => {
  const parsed = InspectSchema.safeParse({
    spaceId: req.nextUrl.searchParams.get("spaceId"),
    userId: req.nextUrl.searchParams.get("userId"),
  });
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid parameters", 400);
  const { spaceId, userId } = parsed.data;
  const space = await getSpace(spaceId);
  if (!space) return fail("NOT_FOUND", "Space not found", 404);
  // Any authenticated user may inspect their OWN effective permissions.
  // Inspecting another user's permissions requires admin/hod/sysadmin.
  const isSelf = auth.userId === userId;
  const isAdmin = ["admin", "sysadmin", "hod"].includes(auth.role);
  if (!isSelf && !isAdmin) return fail("FORBIDDEN", "Cannot inspect another user's permissions", 403);
  const overrides = await query(
    `SELECT scope_type, scope_id, user_id, can_view, can_upload, can_edit, can_move, can_delete, can_manage_structure, can_manage_permissions
       FROM public.resource_permissions
      WHERE (scope_type = 'user' AND user_id = $1::uuid)
         OR (scope_type = 'space' AND scope_id = $2)
         OR (scope_type = 'class' AND scope_id = $3)`,
    [userId, spaceId, space.class_id],
  );
  const effective = await resolveResourcePermissions(
    { ...auth, userId } as any,
    { classId: space.class_id, spaceId, operation: "view" },
  );
  return ok({ overrides: overrides.rows, effective: effective.profile, grantedBy: effective.grantedBy });
}, { route: "/api/resources/permissions", auth: "user", requiredRole: ["admin", "sysadmin", "hod", "faculty", "student", "cr"], rateLimit: { keyPrefix: "res-perm-get", maxRequests: 60, windowMs: 60_000 } });

export const POST = withApiChain(async (req: NextRequest, { auth }) => {
  const body = await req.json().catch(() => null);
  const parsed = OverrideSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION_ERROR", "Invalid body", 400);
  const { spaceId, userId, ...perms } = parsed.data;
  const space = await getSpace(spaceId);
  if (!space) return fail("NOT_FOUND", "Space not found", 404);

  const fieldMap: Record<string, string> = {
    canView: "can_view", canUpload: "can_upload", canEdit: "can_edit", canMove: "can_move",
    canDelete: "can_delete", canManageStructure: "can_manage_structure", canManagePermissions: "can_manage_permissions",
  };
  const cols: string[] = [];
  const vals: unknown[] = [];
  for (const [k, col] of Object.entries(fieldMap)) {
    if ((perms as Record<string, unknown>)[k] !== undefined) {
      cols.push(col);
      vals.push((perms as Record<string, unknown>)[k]);
    }
  }
  if (cols.length === 0) return fail("VALIDATION_ERROR", "No permissions provided", 400);

  const placeholders = cols.map((_, i) => `$${i + 3}`);
  const sets = cols.map((c, i) => `${c} = $${i + 3}`).join(", ");
  await query(
    `INSERT INTO public.resource_permissions (scope_type, scope_id, user_id, ${cols.join(", ")})
     VALUES ('user', $1, $2::uuid, ${placeholders.join(", ")})
     ON CONFLICT (scope_type, scope_id, user_id) DO UPDATE SET ${sets}, updated_at = NOW()`,
    [spaceId, userId, ...vals],
  );
  return ok({ saved: true });
}, { route: "/api/resources/permissions", auth: "user", requiredRole: ["admin", "sysadmin", "hod"], rateLimit: { keyPrefix: "res-perm-post", maxRequests: 30, windowMs: 60_000 } });

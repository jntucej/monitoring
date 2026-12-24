/* eslint-disable */
/**
 * Per-assignment management (Phase E).
 *
 * PATCH /api/sysadmin/assignments/[id] — revoke an assignment
 *   body: { revokeReason?: string }
 * DELETE /api/sysadmin/assignments/[id] — hard revoke (mark revoked + revoked_at)
 *
 * Backend-authoritative: caller must be sysadmin; assignment must exist;
 * already-revoked assignments are idempotent no-ops.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { isSuperAdmin } from "@/lib/roles";

async function handlePatch(
  req: NextRequest,
  { auth, params }: { auth: AuthContext; params: { id: string } },
): Promise<Response> {
  if (!isSuperAdmin(auth.role)) return fail("FORBIDDEN", "Sysadmin only", 403);

  const id = params.id;
  let body: { revokeReason?: string } = {};
  try { body = await req.json(); } catch { body = {}; }

  try {
    // Idempotent: mark revoked regardless of current status.
    const { rows } = await query(
      `UPDATE public.user_assignments
        SET status = 'revoked', revoked_at = now(), revoked_by = $2,
            revoke_reason = COALESCE($3, revoke_reason), updated_at = now()
       WHERE id = $1
       RETURNING id, status, revoked_at, revoked_by, revoke_reason`,
      [id, auth.userId, body.revokeReason ?? null],
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Assignment not found", 404);
    return ok({ assignment: rows[0] });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to revoke assignment", 500);
  }
}

async function handleDelete(
  _req: NextRequest,
  { auth, params }: { auth: AuthContext; params: { id: string } },
): Promise<Response> {
  if (!isSuperAdmin(auth.role)) return fail("FORBIDDEN", "Sysadmin only", 403);

  try {
    const { rows } = await query(
      `UPDATE public.user_assignments
        SET status = 'revoked', revoked_at = now(), revoked_by = $2,
            revoke_reason = 'hard delete via API', updated_at = now()
       WHERE id = $1
       RETURNING id`,
      [params.id, auth.userId],
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Assignment not found", 404);
    return ok({ revoked: true, id: params.id });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to revoke assignment", 500);
  }
}

export const PATCH = withApiChain(handlePatch, {
  route: "/api/sysadmin/assignments/[id]",
  auth: "user",
  rateLimit: { keyPrefix: "sysadmin_assignments_revoke", maxRequests: 30 },
});
export const DELETE = withApiChain(handleDelete, {
  route: "/api/sysadmin/assignments/[id]",
  auth: "user",
  rateLimit: { keyPrefix: "sysadmin_assignments_delete", maxRequests: 30 },
});

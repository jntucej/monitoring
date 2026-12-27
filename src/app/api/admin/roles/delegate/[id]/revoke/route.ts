// /api/admin/roles/delegate/[id]/revoke/route.ts
// AUTHZ-09: the `delegations` table has a `revoked_at` column that NOTHING
// set — a granted delegation could only lapse by TTL. This route closes that
// gap: admin/sysadmin may revoke any active delegation; a delegator may
// revoke one they granted. Revocation is immediate (the resolver's fallback
// reads `revoked_at IS NULL` per gate check, so no cache invalidation is
// needed) and is audited as a sensitive mutation.

import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const id = req.nextUrl.pathname.split("/").filter(Boolean).slice(-2, -1)[0];
  if (!id) {
    return fail("VALIDATION_ERROR", "delegation id required", 400);
  }

  const { rows } = await query<{
    id: string;
    delegator_id: string;
    role: string;
    scope_entity: string | null;
    revoked_at: string | null;
    expires_at: string;
  }>(
    `SELECT id, delegator_id, role, scope_entity, revoked_at, expires_at
       FROM public.delegations
      WHERE id = $1
      LIMIT 1`,
    [id]
  );
  const row = rows[0];
  if (!row) {
    return fail("NOT_FOUND", "Delegation not found", 404);
  }
  if (row.revoked_at !== null) {
    // Idempotent: already revoked — do not fail, do not double-audit.
    return ok({ delegationId: row.id, revoked: true, alreadyRevoked: true });
  }

  // Only the admin tier or the original delegator may revoke.
  const isPrivileged = auth.role === "admin" || auth.role === "sysadmin";
  if (!isPrivileged && row.delegator_id !== auth.userId) {
    return fail("FORBIDDEN", "Only the delegator or an admin may revoke this delegation", 403);
  }

  await query(
    `UPDATE public.delegations
        SET revoked_at = now()
      WHERE id = $1 AND revoked_at IS NULL`,
    [id]
  );

  await recordMutationAudit({
    actorId: auth.userId,
    roleContext: auth.role,
    action: "role_delegation_revoke",
    resource: "delegations",
    resourceId: row.id,
    beforeState: { role: row.role, scopeEntity: row.scope_entity, expiresAt: row.expires_at },
    afterState: { revoked: true, revokedAt: new Date().toISOString() },
  });

  return ok({ delegationId: row.id, revoked: true });
}

export const POST = withMutationGuard(implPost, {
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "admin-delegate-revoke", maxRequests: 20 },
});

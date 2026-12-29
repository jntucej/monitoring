import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

interface DependencyRow {
  assignment_id: string;
  responsibility_type: string;
  scope: string | null;
  current_owner: string | null;
  status: string | null;
}

async function listDependencies(req: NextRequest, ctx: ApiChainContext) {
  try {
    const url = new URL(req.url);
    const userId = url.searchParams.get("userId");
    if (!userId) return fail("MISSING_USER", "userId required", 400);

    // Collect all active responsibilities the user owns.
    const { rows } = await query<DependencyRow>(
      `SELECT ra.id AS assignment_id, ra.role AS responsibility_type,
              ra.scope_id AS scope, u.unique_id AS current_owner, ra.status
         FROM role_assignments ra
         JOIN users u ON u.id = ra.user_id
        WHERE ra.user_id = $1::uuid AND ra.status = 'active'
        UNION ALL
        SELECT fa.id::text, 'faculty_assignment', NULL, u.unique_id, 'active'
          FROM faculty_assignments fa
          JOIN users u ON u.id = fa.faculty_id
         WHERE fa.faculty_id = $1::uuid AND fa.is_active = true
        UNION ALL
        SELECT c.class_teacher_id::text, 'class_teacher', c.id, u.unique_id, 'active'
          FROM classes c
          JOIN users u ON u.id = c.class_teacher_id
         WHERE c.class_teacher_id = $1::uuid AND c.is_active = true`,
      [userId]
    );
    return ok({ dependencies: rows, count: rows.length });
  } catch (err) {
    log.error({ msg: "reassignment.dependencies_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to list dependencies", 500);
  }
}

async function reassignRole(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const userId = body?.userId ?? req.headers.get("x-user-id");
    const newUserId = body?.newUserId ? String(body.newUserId) : null;
    const role = body?.role ? String(body.role) : null;
    const scopeType = body?.scopeType ? String(body.scopeType) : null;
    const scopeId = body?.scopeId ? String(body.scopeId) : null;

    if (!userId || !newUserId) return fail("VALIDATION_ERROR", "userId + newUserId required", 400);
    if (!role || !scopeType || !scopeId) return fail("VALIDATION_ERROR", "role, scopeType, scopeId required", 400);
    if (userId === newUserId) return fail("INVALID_TARGET", "Target must differ from source", 400);

    const result = await withTransaction(async (client) => {
      // 1. End source role assignment for this role+scope
      const endRes = await client.query(
        `UPDATE role_assignments SET status = 'ended', updated_at = now()
         WHERE user_id = $1::uuid AND role = $2 AND scope_type = $3 AND scope_id = $4::text AND status = 'active'
         RETURNING id`,
        [userId, role, scopeType, scopeId]
      );
      if (endRes.rows.length === 0) {
        return { reassigned: false, reason: "No active assignment found" };
      }

      // 2. Check target has no conflicting active assignment for same role+scope
      const conflict = await client.query(
        `SELECT id FROM role_assignments WHERE user_id = $1::uuid AND role = $2 AND scope_type = $3 AND scope_id = $4::text AND status = 'active'`,
        [newUserId, role, scopeType, scopeId]
      );
      if (conflict.rows.length > 0) {
        return { reassigned: false, reason: "Target already has active assignment" };
      }

      // 3. Create new assignment for target
      await client.query(
        `INSERT INTO role_assignments (user_id, role, scope_type, scope_id, status, assigned_by)
         VALUES ($1::uuid, $2, $3, $4::text, 'active', $5::uuid)`,
        [newUserId, role, scopeType, scopeId, auth.userId]
      );
      return { reassigned: true, from: userId, to: newUserId, role, scopeType, scopeId };
    });

    if (!result.reassigned) return fail("REASSIGNMENT_FAILED", result.reason ?? "Reassignment failed", 400);
    return ok(result);
  } catch (err) {
    log.error({ msg: "reassignment.reassign_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to reassign role", 500);
  }
}

export const GET = withApiChain(listDependencies, { route: "/api/admin/identity/reassignment", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "r_list", maxRequests: 60 } });
export const POST = withApiChain(reassignRole, { route: "/api/admin/identity/reassignment", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "r_reassign", maxRequests: 30 } });

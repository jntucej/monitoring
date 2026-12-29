import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

interface UnassignedRow {
  id: string;
  user_id: string;
  unique_id: string | null;
  name: string | null;
  role: string;
  status: string;
  department_id: string | null;
  missing_config: Record<string, unknown>;
  suggested_roles: string[];
  valid_scopes: string[];
  responsible_admin: string | null;
  status: string;
  created_at: string;
}

async function listUnassigned(_req: NextRequest, _ctx: ApiChainContext) {
  try {
    const { rows } = await query<UnassignedRow>(
      `SELECT uq.id, uq.user_id, u.unique_id, u.name, u.role, u.status,
              uq.missing_config, uq.suggested_roles, uq.valid_scopes,
              uq.responsible_admin, uq.status, uq.created_at,
              u.department_id
         FROM unassigned_users_queue uq
         JOIN users u ON u.id = uq.user_id
        ORDER BY uq.created_at DESC`
    );
    return ok(rows);
  } catch (err) {
    log.error({ msg: "unassigned_users.list_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to list unassigned users", 500);
  }
}

async function resolveUnassigned(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const userId = body?.userId ?? req.headers.get("x-user-id");
    if (!userId) return fail("MISSING_USER", "userId required", 400);
    const role = body?.role ? String(body.role) : null;
    const scopeType = body?.scopeType ? String(body.scopeType) : null;
    const scopeId = body?.scopeId ? String(body.scopeId) : null;
    const responsibilityIds = body?.responsibilityIds ? Array.isArray(body.responsibilityIds) ? body.responsibilityIds.filter((s: any) => typeof s === "string") : [] : [];
    if (!role || !scopeType || !scopeId) return fail("VALIDATION_ERROR", "role, scopeType, scopeId required", 400);

    const { rows } = await query(
      `UPDATE unassigned_users_queue SET status = 'resolved', resolved_at = now(), resolved_by = $2 WHERE user_id = $1 RETURNING id, user_id, status`,
      [userId, auth.userId]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Unassigned user not found", 404);

    // End any existing active assignment for this role+scope, create new assignment
    await query(
      `UPDATE role_assignments SET status = 'ended', updated_at = now()
       WHERE user_id = $1 AND role = $2 AND scope_type = $3 AND (scope_id IS NOT DISTINCT FROM $4) AND status = 'active'`,
      [userId, role, scopeType, scopeId]
    );
    await query(
      `INSERT INTO role_assignments (user_id, role, scope_type, scope_id, status, assigned_by)
       VALUES ($1::uuid, $2, $3, $4::text, 'active', $5::uuid)`,
      [userId, role, scopeType, scopeId, auth.userId]
    );

    // Auto-activate user account if not active
    await query(`UPDATE users SET status = 'ACTIVE' WHERE id = $1::uuid AND status <> 'ACTIVE'`, [userId]);

    return ok({ resolved: true, userId, role, scopeType, scopeId });
  } catch (err) {
    log.error({ msg: "unassigned_users.resolve_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to resolve unassigned user", 500);
  }
}

async function escalateUnassigned(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const userId = body?.userId ?? req.headers.get("x-user-id");
    if (!userId) return fail("MISSING_USER", "userId required", 400);
    const { rows } = await query(
      `UPDATE unassigned_users_queue SET status = 'escalated' WHERE user_id = $1 RETURNING id`,
      [userId]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Unassigned user not found", 404);
    return ok({ escalated: true, userId });
  } catch (err) {
    log.error({ msg: "unassigned_users.escalate_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to escalate", 500);
  }
}

export const GET = withApiChain(listUnassigned, { route: "/api/admin/identity/unassigned-users", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "uq_list", maxRequests: 60 } });
export const POST = withApiChain(resolveUnassigned, { route: "/api/admin/identity/unassigned-users", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "uq_resolve", maxRequests: 30 } });
export const PATCH = withApiChain(escalateUnassigned, { route: "/api/admin/identity/unassigned-users", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "uq_escalate", maxRequests: 20 } });

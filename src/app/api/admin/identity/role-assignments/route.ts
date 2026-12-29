import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

async function listRoleAssignments(_req: NextRequest, _ctx: ApiChainContext) {
  try {
    const url = new URL(_req.url);
    const userId = url.searchParams.get("userId") ?? null;
    const role = url.searchParams.get("role") ?? null;
    const status = url.searchParams.get("status") ?? null;

    let where = "1=1";
    const params: any[] = [];
    const push = (cond: string, val: any) => { params.push(val); where += ` AND ${cond.replace('?', `$${params.length}`)}`; };

    if (userId) push("ra.user_id = ?", userId);
    if (role) push("ra.role = ?", role);
    if (status) push("ra.status = ?", status);

    const { rows } = await query(
      `SELECT ra.id, ra.user_id, u.unique_id, u.name AS user_name,
              ra.role, ra.scope_type, ra.scope_id, ra.scope_name,
              ra.effective_start, ra.effective_end, ra.status, ra.reason,
              ra.assigned_by, ab.name AS assigned_by_name,
              ra.approval_reference, ra.notes, ra.created_at, ra.updated_at
         FROM role_assignments ra
         JOIN users u ON u.id = ra.user_id
         LEFT JOIN users ab ON ab.id = ra.assigned_by
        WHERE ${where}
        ORDER BY ra.created_at DESC`,
      params
    );
    return ok(rows);
  } catch (err) {
    log.error({ msg: "role_assignments.list_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to list role assignments", 500);
  }
}

async function createRoleAssignment(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);
    const userId = body.userId ? String(body.userId) : null;
    const role = body.role ? String(body.role) : null;
    const scopeType = body.scopeType ? String(body.scopeType) : "department";
    const scopeId = body.scopeId ? String(body.scopeId) : null;
    const scopeName = body.scopeName ? String(body.scopeName) : null;
    const effectiveStart = body.effectiveStart ? new Date(String(body.effectiveStart)) : null;
    const effectiveEnd = body.effectiveEnd ? new Date(String(body.effectiveEnd)) : null;
    const reason = body.reason ? String(body.reason) : null;
    const approvalReference = body.approvalReference ? String(body.approvalReference) : null;

    if (!userId || !role) return fail("VALIDATION_ERROR", "userId + role required", 400);
    if (!["department", "program", "class", "institution"].includes(scopeType)) {
      return fail("VALIDATION_ERROR", "scopeType must be department/program/class/institution", 400);
    }

    const result = await withTransaction(async (client) => {
      // End overlapping active assignments for same role+scope
      await client.query(
        `UPDATE role_assignments SET status = 'ended', updated_at = now()
         WHERE user_id = $1::uuid AND role = $2 AND scope_type = $3 AND status = 'active'`,
        [userId, role, scopeType]
      );
      const { rows: r } = await client.query(
        `INSERT INTO role_assignments (user_id, role, scope_type, scope_id, scope_name,
                                       effective_start, effective_end, status, reason,
                                       assigned_by, approval_reference)
         VALUES ($1::uuid, $2, $3, $4::text, $5, $6::timestamptz, $7::timestamptz,
                 $8, $9, $10::uuid, $11)
         RETURNING id, user_id, role, scope_type, scope_id, scope_name,
           effective_start, effective_end, status, reason, assigned_by,
           approval_reference, notes, created_at, updated_at`,
        [userId, role, scopeType, scopeId, scopeName, effectiveStart, effectiveEnd,
         "active", reason, auth.userId, approvalReference]
      );
      return r;
    });
    return ok({ roleAssignment: result[0] }, 201);
  } catch (err) {
    log.error({ msg: "role_assignments.create_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to create role assignment", 500);
  }
}

async function endRoleAssignment(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const id = body?.id ?? req.headers.get("x-id");
    if (!id) return fail("MISSING_ID", "Role assignment id required", 400);
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);
    const reason = body.reason ? String(body.reason) : null;

    const { rows } = await query(
      `UPDATE role_assignments SET status = 'ended', updated_at = now(), reason = COALESCE($2, reason)
       WHERE id = $1::uuid AND status = 'active' RETURNING id, user_id, role, status`,
      [id, reason]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Active role assignment not found", 404);
    return ok({ ended: true, id, roleAssignment: rows[0] });
  } catch (err) {
    log.error({ msg: "role_assignments.end_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to end role assignment", 500);
  }
}

export const GET = withApiChain(listRoleAssignments, { route: "/api/admin/identity/role-assignments", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "ra_list", maxRequests: 60 } });
export const POST = withApiChain(createRoleAssignment, { route: "/api/admin/identity/role-assignments", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "ra_create", maxRequests: 20 } });
export const PATCH = withApiChain(endRoleAssignment, { route: "/api/admin/identity/role-assignments", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "ra_end", maxRequests: 30 } });

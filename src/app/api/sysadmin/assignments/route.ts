/* eslint-disable */
/**
 * Sysadmin assignment management API (Phase E).
 *
 * GET    /api/sysadmin/assignments   — list assignments (filter by user/role/status)
 * POST   /api/sysadmin/assignments   — create/update an assignment
 *
 * Backend-authoritative: caller must be sysadmin. Frontend visibility never
 * substitutes for authorization.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { isSuperAdmin, ROLES } from "@/lib/roles";

export interface AssignmentRow {
  id: string;
  user_id: string;
  role: string;
  scope_type: string;
  scope_id: string | null;
  status: string;
  valid_from: string | Date;
  valid_until: string | Date | null;
  granted_by: string | null;
  granted_at: string | Date | null;
  revoked_by: string | null;
  revoked_at: string | Date | null;
  revoke_reason: string | null;
  created_at: string | Date | null;
  updated_at: string | Date | null;
  // hydrated
  user_email: string | null;
  user_handle: string | null;
  grantor_email: string | null;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  if (!isSuperAdmin(auth.role)) return fail("FORBIDDEN", "Sysadmin only", 403);

  const userId = req.nextUrl.searchParams.get("userId") || undefined;
  const role = req.nextUrl.searchParams.get("role") || undefined;
  const status = req.nextUrl.searchParams.get("status") || undefined;
  const limit = Math.min(parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10) || 50, 200);
  const offset = Math.max(parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10) || 0, 0);

  const params: any[] = [];
  const where: string[] = [];
  let p = 1;

  if (userId) { where.push(`ua.user_id = $${p++}`); params.push(userId); }
  if (role) { where.push(`ua.role = $${p++}`); params.push(role); }
  if (status) { where.push(`ua.status = $${p++}`); params.push(status); }

  params.push(limit, offset);

  const { rows } = await query<AssignmentRow>(
    `SELECT ua.id, ua.user_id, ua.role, ua.scope_type, ua.scope_id, ua.status,
            ua.valid_from, ua.valid_until, ua.granted_by, ua.granted_at,
            ua.revoked_by, ua.revoked_at, ua.revoke_reason, ua.created_at, ua.updated_at,
            u.email AS user_email, u.handle AS user_handle,
            g.email AS grantor_email
       FROM public.user_assignments ua
       JOIN public.users u ON u.id = ua.user_id
       LEFT JOIN public.users g ON g.id = ua.granted_by
      ${where.length ? `WHERE ${where.join(" AND ")} ` : ""}
      ORDER BY ua.created_at DESC
      LIMIT $${p++} OFFSET $${p}`,
    params,
  );
  return ok({ assignments: rows, limit, offset });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  if (!isSuperAdmin(auth.role)) return fail("FORBIDDEN", "Sysadmin only", 403);

  let body: {
    userId?: string;
    role?: string;
    scopeType?: string;
    scopeId?: string | null;
    status?: string;
    validFrom?: string;
    validUntil?: string | null;
  } = {};
  try { body = await req.json(); } catch { return fail("BAD_REQUEST", "Invalid JSON", 400); }

  if (!body.userId || !body.role) return fail("BAD_REQUEST", "userId and role required", 400);

  const roleValid = new Set<string>(Object.values(ROLES));
  if (!roleValid.has(body.role)) return fail("BAD_REQUEST", `Invalid role: ${body.role}`, 400);

  try {
    const ins = await query<AssignmentRow>(
      `INSERT INTO public.user_assignments
        (user_id, role, scope_type, scope_id, status, valid_from, valid_until, granted_by, granted_at)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, now()), $7, $8, now())
       RETURNING id, user_id, role, scope_type, scope_id, status, valid_from, valid_until,
                 granted_by, granted_at, revoked_by, revoked_at, revoke_reason, created_at, updated_at`,
      [body.userId, body.role, body.scopeType ?? "institution", body.scopeId ?? null,
        body.status ?? "active", body.validFrom, body.validUntil ?? null, auth.userId],
    );
    const created = ins.rows[0];
    // Audit after insert so the record links to the real assignment id
    // (the history endpoint filters on details->>'assignmentId').
    try {
      const { addAudit } = await import("@/lib/db");
      await addAudit({ action: "ASSIGNMENT_CREATED", userId: auth.userId, role: auth.role as any, details: { assignmentId: created.id, targetUserId: body.userId, role: body.role, scopeType: body.scopeType ?? "institution", scopeId: body.scopeId ?? null } });
    } catch {}
    return ok({ assignment: created });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to create assignment", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/sysadmin/assignments",
  auth: "user",
  rateLimit: { keyPrefix: "sysadmin_assignments_get", maxRequests: 60 },
});
export const POST = withApiChain(handlePost, {
  route: "/api/sysadmin/assignments",
  auth: "user",
  rateLimit: { keyPrefix: "sysadmin_assignments_post", maxRequests: 30 },
});

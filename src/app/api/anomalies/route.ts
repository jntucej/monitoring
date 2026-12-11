import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/anomalies — open anomaly queue.
 * Scope: ADMIN/PRINCIPAL/SUPERVISOR see all; VP/HOD see their escalation
 * targets; OPERATOR/WARKER see only their assigned role.
 */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.nextUrl.href);
  const role = ctx.auth.role;
  const allowedRoles = ["admin","principal","vice_principal","hod","supervisor","operator","worker"];
  if (!allowedRoles.includes(role)) return fail("FORBIDDEN", "role not in anomaly queue scope", 403);

  const typeFilter = url.searchParams.get("type") ?? "";
  const status = url.searchParams.get("status") ?? "OPEN";
  const severityMin = url.searchParams.get("severity_min") ?? "";
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 200);

  const conditions: string[] = ["f.status = $1", "f.tenant_id = 'cej'"];
  const params: unknown[] = [status];

  if (typeFilter) { conditions.push(`f.anomaly_type = $${params.length + 1}`); params.push(typeFilter); }
  if (severityMin) { conditions.push(`f.severity IN ($${params.length + 1}, 'HIGH', 'CRITICAL')`); params.push(severityMin); }

  // Role-scoped visibility
  if (role === "hod" || role === "operator" || role === "worker") {
    conditions.push(`f.assigned_role = $${params.length + 1}`);
    params.push(role);
  }

  const where = conditions.join(" AND ");
  const r = await query(
    `SELECT f.id::text, f.person_id::text, f.anomaly_type, f.severity, f.status,
            f.assigned_role, f.evidence_json, f.created_at, f.resolved_at,
            COALESCE(u.full_name, u.email, f.person_id::text) AS person_name
     FROM public.presence_reconciliation_flags f
     LEFT JOIN public.users u ON u.id = f.person_id
     WHERE ${where}
     ORDER BY CASE f.severity WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END, f.created_at DESC
     LIMIT $${params.length + 1}`,
    [...params, limit],
  );
  return ok({ rows: r.rows, count: r.rows.length });
}

export const GET = withAuthorization(handleGet, {});

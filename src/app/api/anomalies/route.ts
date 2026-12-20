import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEVERITY_RANK: Record<string, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
const ALLOWED_STATUSES = ["OPEN", "FORWARDED", "RESOLVED", "DISMISSED"];
const SCOPED_ROLES = ["admin", "principal", "vice_principal", "hod", "supervisor", "operator", "worker"];

const SELECTION = `SELECT f.id::text, f.person_id::text, f.anomaly_type, f.severity, f.status,
            f.assigned_role, f.evidence_json, f.created_at, f.resolved_at,
            f.flag_date, f.resolution_note, f.candidate_type,
            COALESCE(u.name, u.email, f.person_id::text) AS person_name
     FROM public.presence_reconciliation_flags f
     LEFT JOIN public.users u ON u.id = f.person_id`;

function parseFilters(url: URL, ctx: { auth: AuthContext }): {
  where: string[];
  params: unknown[];
  error?: { code: string; message: string; status: number };
} {
  const p = url.searchParams;
  const where: string[] = ["f.tenant_id = 'cej'"];
  const params: unknown[] = [];
  const add = (clause: string, value?: unknown): void => {
    if (value !== undefined) params.push(value);
    where.push(clause.replace("$", params.length === 0 ? "$" : `$${params.length}`));
  };

  const status = (p.get("status") ?? "OPEN").toUpperCase();
  if (status !== "ALL" && !ALLOWED_STATUSES.includes(status)) {
    return { where, params, error: { code: "VALIDATION", message: "status must be OPEN|FORWARDED|RESOLVED|DISMISSED|ALL", status: 400 } };
  }
  if (status !== "ALL") add("f.status = $", status);

  const typeFilter = p.get("type") ?? "";
  if (typeFilter) add("f.anomaly_type = $", typeFilter);

  const severity = (p.get("severity") ?? "").toUpperCase();
  if (severity && !(severity in SEVERITY_RANK)) {
    return { where, params, error: { code: "VALIDATION", message: "severity must be LOW|MEDIUM|HIGH|CRITICAL", status: 400 } };
  }
  if (severity) add("f.severity = $", severity);

  const severityMin = (p.get("severity_min") ?? "").toUpperCase();
  if (severityMin && !(severityMin in SEVERITY_RANK)) {
    return { where, params, error: { code: "VALIDATION", message: "severity_min must be LOW|MEDIUM|HIGH|CRITICAL", status: 400 } };
  }
  if (severityMin) {
    const higher = Object.keys(SEVERITY_RANK).filter((k) => SEVERITY_RANK[k] >= SEVERITY_RANK[severityMin]);
    const clause = `f.severity IN (${higher.map((_, i) => `$${params.length + i + 1}`).join(", ")})`;
    params.push(...higher);
    where.push(clause);
  }

  const from = p.get("from") ?? "";
  if (from) add("f.created_at >= $", from);
  const to = p.get("to") ?? "";
  if (to) add("f.created_at <= $", to);

  const personId = p.get("person_id") ?? "";
  if (personId && !UUID_RE.test(personId)) {
    return { where, params, error: { code: "VALIDATION", message: "person_id must be a UUID", status: 400 } };
  }
  if (personId) add("f.person_id = $", personId);

  const roleFilter = p.get("role") ?? "";
  if (roleFilter && !SCOPED_ROLES.includes(roleFilter.toLowerCase())) {
    return { where, params, error: { code: "VALIDATION", message: "role filter not recognized", status: 400 } };
  }
  if (roleFilter) add("f.assigned_role = $", roleFilter.toLowerCase());

  const role = ctx.auth.role;
  if (role === "operator" || role === "worker") {
    add("f.assigned_role = $ AND f.assigned_role IS NOT NULL", role);
  }

  return { where, params };
}

async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const role = ctx.auth.role;
  if (!SCOPED_ROLES.includes(role)) return fail("FORBIDDEN", "role not in anomaly queue scope", 403);

  const url = new URL(req.nextUrl.href);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 50) || 50, 1), 200);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);

  const f = parseFilters(url, ctx);
  if (f.error) return fail(f.error.code, f.error.message, f.error.status);

  // HOD: scope to their department (from their profile; falls back to
  // assigned_role if the profile has no department_code).
  if (role === "hod") {
    const prof = await query(`SELECT department_code FROM public.users WHERE id = $1::uuid LIMIT 1`, [ctx.auth.userId]);
    const dept = String((prof.rows[0] as { department_code?: string } | undefined)?.department_code ?? "");
    if (dept) {
      f.where.push("COALESCE(f.department_code, u.department_code) = $");
      f.params.push(dept);
    } else {
      f.where.push("f.assigned_role = 'hod'");
    }
  }

  const where = f.where.join(" AND ");
  const totalR = await query(
    `SELECT COUNT(*) AS n FROM public.presence_reconciliation_flags f
       LEFT JOIN public.users u ON u.id = f.person_id WHERE ${where}`,
    f.params,
  );
  const total = Number((totalR.rows[0] as { n: string } | undefined)?.n ?? 0);

  const r = await query(
    `${SELECTION}
     WHERE ${where}
     ORDER BY CASE f.severity WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
              f.created_at DESC
     LIMIT $${f.params.length + 1} OFFSET $${f.params.length + 2}`,
    [...f.params, limit, offset],
  );

  return ok({
    rows: r.rows,
    count: r.rows.length,
    total,
    limit,
    offset,
    hasMore: offset + r.rows.length < total,
  });
}

export const GET = withAuthorization(handleGet, {});

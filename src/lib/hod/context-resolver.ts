// src/lib/hod/context-resolver.ts
// HOD Role Intelligence context resolver.
//
// Resolves the authenticated HOD's trusted departmental operating context from
// authoritative CEJOS records: identity, the FULL set of departments the HOD
// chairs, department permissions, assigned faculty/classes/subjects, academic
// year/semester, and pending responsibilities.
//
// Department isolation (ABSOLUTE):
//   - An HOD may chair MULTIPLE departments. The authoritative resolution is
//     the home department (users.department_id) UNION the user_departments
//     junction rows — exactly the pattern /api/hod/dashboard uses. Every
//     department-scoped query downstream MUST scope to this resolved set with
//     `department_id = ANY($1::text[])`, never a single equality.
//   - Department identity comes ONLY from the authenticated server-side
//     context. A department id supplied by the LLM or user is never trusted as
//     proof of authorization.
//   - If a caller has no resolvable department, scoped retrieval fails closed
//     (empty / error) rather than leaking all departments.
//
// Backend authorization and RLS remain authoritative; this resolver only shapes
// what the agent may reason about for the caller's own scope.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/** Roles that may exercise HOD departmental intelligence. Mirrors the HOD API
 *  surfaces' requiredRole sets (dashboard/exam-review/retention/workforce). */
export const HOD_CONTEXT_ROLES = new Set([
  "hod",
  "admin",
  "sysadmin",
  "principal",
  "vice_principal",
  "dean",
  "controller_examinations",
]);

export interface HodDepartment {
  code: string;
  name: string | null;
  isPrimary: boolean;
}

export interface HodContext {
  hodId: string;
  name: string | null;
  role: string;
  /** Home department code (users.department_id), if any. */
  homeDepartmentId: string | null;
  /** FULL set of departments this HOD chairs (home + junction rows). Every
   *  department-scoped query must scope to this set. */
  departments: HodDepartment[];
  /** Convenience: the primary department code (home, else first junction). */
  primaryDepartmentId: string | null;
  departmentName: string | null;
  /** Whether the caller has at least one resolvable department. False means
   *  scoped retrieval must fail closed. */
  hasDepartmentScope: boolean;
  resolvedAt: string;
}

/** Resolve the trusted HOD departmental context for an authenticated user.
 *
 * @throws Error("HOD_NOT_FOUND") when the caller is not an HOD-context role.
 * Never throws for a missing department — that degrades to
 * hasDepartmentScope=false so downstream tools fail closed.
 */
export async function resolveHodContext(auth: AuthContext): Promise<HodContext> {
  const resolvedAt = new Date().toISOString();

  if (!HOD_CONTEXT_ROLES.has(auth.role)) {
    throw new Error("HOD_NOT_FOUND");
  }

  // ── 1. Identity + home department ────────────────────────────────────────
  const userRes = await query<{ id: string; name: string | null; department_id: string | null }>(
    `SELECT id, name, department_id
       FROM public.users
      WHERE id = $1::uuid AND deleted_at IS NULL
      LIMIT 1`,
    [auth.userId],
  );
  const u = userRes.rows[0];
  if (!u) {
    throw new Error("HOD_NOT_FOUND");
  }

  // ── 2. Full chaired-department set (home + junction) ─────────────────────
  // This is the authoritative multi-department resolution. Admin/sysadmin are
  // institution-wide; for them the set is informational only and scoped
  // queries may legitimately span all departments, but we still resolve the
  // junction so the shape is uniform.
  const junctionRes = await query<{ department_id: string; is_primary: boolean }>(
    `SELECT department_id, is_primary
       FROM public.user_departments
      WHERE user_id = $1::uuid`,
    [auth.userId],
  ).catch(() => ({ rows: [] as { department_id: string; is_primary: boolean }[] }));

  const codeSet = new Set<string>();
  if (u.department_id) codeSet.add(u.department_id);
  for (const row of junctionRes.rows) {
    if (row.department_id) codeSet.add(row.department_id);
  }
  const codes = Array.from(codeSet);

  // Resolve department names (best-effort; a missing departments row degrades
  // to the code as the display name).
  const nameMap = new Map<string, string | null>();
  if (codes.length > 0) {
    const deptRes = await query<{ code: string; name: string | null }>(
      `SELECT code, name FROM public.departments WHERE code = ANY($1::text[])`,
      [codes],
    ).catch(() => ({ rows: [] as { code: string; name: string | null }[] }));
    for (const d of deptRes.rows) nameMap.set(d.code, d.name);
  }

  const primaryJunction = junctionRes.rows.find((r) => r.is_primary)?.department_id ?? null;
  const primaryDepartmentId = u.department_id ?? primaryJunction ?? codes[0] ?? null;

  const departments: HodDepartment[] = codes.map((code) => ({
    code,
    name: nameMap.get(code) ?? null,
    isPrimary: code === primaryDepartmentId,
  }));

  const institutionWide = auth.role === "admin" || auth.role === "sysadmin";

  return {
    hodId: u.id,
    name: u.name,
    role: auth.role,
    homeDepartmentId: u.department_id,
    departments,
    primaryDepartmentId,
    departmentName: primaryDepartmentId ? (nameMap.get(primaryDepartmentId) ?? primaryDepartmentId) : null,
    hasDepartmentScope: institutionWide || codes.length > 0,
    resolvedAt,
  };
}

/** The department codes a scoped query should filter on. For an HOD this is
 *  their full chaired set; for admin/sysadmin it is null (institution-wide,
 *  caller may pass an explicit filter). Returns null when the caller has no
 *  scope AND is not institution-wide, signalling fail-closed. */
export function scopedDepartmentCodes(ctx: HodContext): string[] | null {
  if (ctx.role === "admin" || ctx.role === "sysadmin") return null;
  if (ctx.departments.length === 0) return null;
  return ctx.departments.map((d) => d.code);
}
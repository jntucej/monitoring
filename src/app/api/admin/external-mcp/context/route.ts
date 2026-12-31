// src/app/api/admin/external-mcp/context/route.ts
// GET /api/admin/external-mcp/context — caller's role/assignment context
// surfaced on the external MCP admin page. Backed by real identity tables.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  try {
    const [rolesRes, assignmentsRes] = await Promise.all([
      query<{ role: string }>(
        `SELECT role FROM public.user_roles WHERE user_id = $1`,
        [auth.userId],
      ),
      query<{ id: string; role: string; scope_type: string; scope_id: string | null }>(
        `SELECT id::text AS id, role, scope_type, scope_id
           FROM public.user_assignments
          WHERE user_id = $1
            AND status = 'active'
            AND (valid_until IS NULL OR valid_until > now())`,
        [auth.userId],
      ),
    ]);

    const activeRoles = Array.from(
      new Set([
        auth.role,
        ...(auth.roles ?? []),
        ...rolesRes.rows.map((r) => r.role),
      ]),
    );

    const assignments = assignmentsRes.rows.map((a) =>
      a.scope_id ? `${a.role} (${a.scope_type}:${a.scope_id})` : `${a.role} (${a.scope_type})`,
    );

    const deptIds = new Set<string>();
    if (auth.departmentId) deptIds.add(auth.departmentId);
    for (const a of assignmentsRes.rows) {
      if (a.scope_type === "department" && a.scope_id) deptIds.add(a.scope_id);
    }

    let authorizedDepartments: string[] = [];
    if (deptIds.size > 0) {
      const deptRes = await query<{ id: string; name: string; code: string | null }>(
        `SELECT id::text AS id, name, code
           FROM public.departments
          WHERE id::text = ANY($1::text[])`,
        [Array.from(deptIds)],
      );
      authorizedDepartments = deptRes.rows.map((d) =>
        d.code ? `${d.name} (${d.code})` : d.name,
      );
    }

    const clientsRes = await query<{ total: number; active: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'active')::int AS active
         FROM public.external_mcp_clients`,
    );

    return ok({
      activeRoles,
      assignments,
      authorizedDepartments,
      clients: {
        total: clientsRes.rows[0]?.total ?? 0,
        active: clientsRes.rows[0]?.active ?? 0,
      },
    });
  } catch (err) {
    console.error("admin/external-mcp/context GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load external MCP context.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

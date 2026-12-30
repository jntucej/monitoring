// src/app/api/admin/roles/hierarchy/route.ts
// GET /api/admin/roles/hierarchy — role hierarchy for admin composite modules.
// Admin/sysadmin only. Reads from public.config_roles_registry.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT role_key, role_value, scope, parent_role, is_active, created_at
       FROM public.config_roles_registry
       ORDER BY role_key`
    ).catch((err) => {
      log.error({ msg: "admin.roles.hierarchy.query.failed", err: String(err) });
      return { rows: [] as never[] };
    });

    return ok({
      count: rows.length,
      hierarchy: rows.map((row: Record<string, unknown>) => ({
        key: row.role_key,
        value: row.role_value,
        scope: row.scope,
        parentRole: row.parent_role,
        isActive: row.is_active,
        createdAt: row.created_at,
      })),
    });
  } catch (err) {
    console.error("admin/roles/hierarchy GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load role hierarchy.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

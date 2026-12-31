// src/app/api/admin/roles/hierarchy/route.ts
// GET /api/admin/roles/hierarchy — role registry for admin composite modules.
// Admin/sysadmin only. Reads real public.config_roles_registry columns.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

type RoleRow = {
  code: string;
  display_name: string;
  is_privileged: boolean;
  is_super: boolean;
  is_active: boolean;
  created_at: string;
};

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<RoleRow>(
      `SELECT code, display_name, is_privileged, is_super, is_active, created_at
       FROM public.config_roles_registry
       ORDER BY code`
    );

    return ok({
      count: rows.length,
      hierarchy: rows.map((row) => ({
        key: row.code,
        value: row.display_name,
        scope: row.is_super ? "super" : row.is_privileged ? "privileged" : "standard",
        parentRole: null,
        isActive: row.is_active,
        isPrivileged: row.is_privileged,
        isSuper: row.is_super,
        createdAt: row.created_at,
      })),
    });
  } catch (err) {
    log.error({ msg: "admin.roles.hierarchy.query.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load role hierarchy.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

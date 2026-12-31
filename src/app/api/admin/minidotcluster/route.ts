// src/app/api/admin/minidotcluster/route.ts
// GET /api/admin/minidotcluster — users per department dot cluster.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ dept: string | null; count: number }>(
      `SELECT COALESCE(d.name, 'Unassigned') AS dept, count(*)::int AS count
         FROM public.users u
         LEFT JOIN public.departments d ON d.id::text = u.department_id::text
        WHERE u.deleted_at IS NULL
        GROUP BY COALESCE(d.name, 'Unassigned')
        ORDER BY count DESC
        LIMIT 20`,
    );

    return ok({
      clusters: rows.map((row) => ({
        label: row.dept ?? "Unassigned",
        value: Number(row.count ?? 0),
      })),
    });
  } catch (err) {
    console.error("admin/minidotcluster GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load dot cluster data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

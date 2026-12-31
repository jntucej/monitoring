// src/app/api/admin/ministackedbar/route.ts
// GET /api/admin/ministackedbar — user counts grouped by role.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ role: string | null; count: number }>(
      `SELECT role, count(*)::int AS count
         FROM public.users
        WHERE deleted_at IS NULL
        GROUP BY role
        ORDER BY count DESC`,
    );

    return ok({
      series: rows.map((row) => ({
        label: String(row.role ?? "unknown"),
        value: Number(row.count ?? 0),
      })),
    });
  } catch (err) {
    console.error("admin/ministackedbar GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load stacked bar.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

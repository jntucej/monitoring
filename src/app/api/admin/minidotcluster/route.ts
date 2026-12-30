// src/app/api/admin/minidotcluster/route.ts
// GET /api/admin/minidotcluster — dot cluster data for admin widgets.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT department_id as dept, count(*) as count
       FROM public.users
       GROUP BY department_id
       ORDER BY count DESC
       LIMIT 20`
    ).catch(() => ({ rows: [] }));

    return ok({
      clusters: rows.map((row: Record<string, unknown>) => ({
        label: String(row.dept ?? "Unassigned"),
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

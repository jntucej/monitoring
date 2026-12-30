// src/app/api/admin/ministackedbar/route.ts
// GET /api/admin/ministackedbar — stacked bar data for admin widgets.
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
      `SELECT role, count(*) as count
       FROM public.users
       GROUP BY role
       ORDER BY count DESC`
    ).catch(() => ({ rows: [] }));

    return ok({
      series: rows.map((row: Record<string, unknown>) => ({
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

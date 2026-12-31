// src/app/api/admin/staff-counter/today/route.ts
// GET /api/admin/staff-counter/today — active staff counter.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ staff_count: number; active_count: number }>(
      `SELECT count(*)::int AS staff_count,
              count(*) FILTER (WHERE status = 'ACTIVE')::int AS active_count
         FROM public.users
        WHERE deleted_at IS NULL
          AND role IN ('faculty', 'staff')`,
    );

    return ok({
      staffCount: Number(rows[0]?.staff_count ?? 0),
      activeStaffCount: Number(rows[0]?.active_count ?? 0),
      date: new Date().toISOString().split("T")[0],
    });
  } catch (err) {
    console.error("admin/staff-counter/today GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load staff counter.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

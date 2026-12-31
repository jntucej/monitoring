// src/app/api/admin/minicountpills/route.ts
// GET /api/admin/minicountpills — user count pills for admin widgets.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{
      total: number;
      active: number;
      suspended: number;
      locked: number;
      disabled: number;
    }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'ACTIVE')::int AS active,
              count(*) FILTER (WHERE status = 'SUSPENDED')::int AS suspended,
              count(*) FILTER (WHERE status = 'LOCKED')::int AS locked,
              count(*) FILTER (WHERE status = 'DISABLED')::int AS disabled
         FROM public.users
        WHERE deleted_at IS NULL`,
    );
    const row = rows[0];

    return ok({
      totalUsers: Number(row?.total ?? 0),
      activeUsers: Number(row?.active ?? 0),
      suspendedUsers: Number(row?.suspended ?? 0),
      lockedUsers: Number(row?.locked ?? 0),
      disabledUsers: Number(row?.disabled ?? 0),
    });
  } catch (err) {
    console.error("admin/minicountpills GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load count pills.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

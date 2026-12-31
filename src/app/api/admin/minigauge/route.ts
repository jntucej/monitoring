// src/app/api/admin/minigauge/route.ts
// GET /api/admin/minigauge — active-user rate gauge.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ total: number; active: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'ACTIVE')::int AS active
         FROM public.users
        WHERE deleted_at IS NULL`,
    );

    const total = Number(rows[0]?.total ?? 0);
    const active = Number(rows[0]?.active ?? 0);
    const value = total > 0 ? Math.round((active / total) * 100) : 0;

    return ok({
      value,
      min: 0,
      max: 100,
      label: "User activation rate",
      unit: "%",
    });
  } catch (err) {
    console.error("admin/minigauge GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load gauge.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

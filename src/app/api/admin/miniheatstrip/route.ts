// src/app/api/admin/miniheatstrip/route.ts
// GET /api/admin/miniheatstrip — heatmap strip data for admin widgets.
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
      `SELECT date_trunc('day', created_at) as day, count(*) as count
       FROM public.activity_log
       WHERE created_at > now() - interval '7 days'
       GROUP BY day
       ORDER BY day ASC`
    ).catch(() => ({ rows: [] }));

    return ok({
      points: rows.map((row: Record<string, unknown>) => ({
        x: row.day,
        y: Number(row.count ?? 0),
      })),
    });
  } catch (err) {
    console.error("admin/miniheatstrip GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load heat strip.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

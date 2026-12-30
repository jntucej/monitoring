// src/app/api/admin/minisparkline/route.ts
// GET /api/admin/minisparkline — sparkline trend data for admin widgets.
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
      `SELECT date_trunc('hour', created_at) as hour, count(*) as count
       FROM public.activity_log
       WHERE created_at > now() - interval '24 hours'
       GROUP BY hour
       ORDER BY hour ASC`
    ).catch(() => ({ rows: [] }));

    return ok({
      points: rows.map((row: Record<string, unknown>) => ({
        x: row.hour,
        y: Number(row.count ?? 0),
      })),
    });
  } catch (err) {
    console.error("admin/minisparkline GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load sparkline.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

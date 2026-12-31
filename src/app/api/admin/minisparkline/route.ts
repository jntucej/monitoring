// src/app/api/admin/minisparkline/route.ts
// GET /api/admin/minisparkline — hourly audit activity over the last 24h.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ hour: string; count: number }>(
      `SELECT date_trunc('hour', timestamp) AS hour, count(*)::int AS count
         FROM public.audit_logs
        WHERE timestamp > now() - interval '24 hours'
        GROUP BY hour
        ORDER BY hour ASC`,
    );

    return ok({
      points: rows.map((row) => ({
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

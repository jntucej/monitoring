// src/app/api/admin/miniheatstrip/route.ts
// GET /api/admin/miniheatstrip — daily audit activity over the last 7 days.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ day: string; count: number }>(
      `SELECT date_trunc('day', timestamp) AS day, count(*)::int AS count
         FROM public.audit_logs
        WHERE timestamp > now() - interval '7 days'
        GROUP BY day
        ORDER BY day ASC`,
    );

    return ok({
      points: rows.map((row) => ({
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

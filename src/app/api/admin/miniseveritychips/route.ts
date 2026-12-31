// src/app/api/admin/miniseveritychips/route.ts
// GET /api/admin/miniseveritychips — open alerts grouped by severity.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ severity: string | null; count: number }>(
      `SELECT severity, count(*)::int AS count
         FROM public.alerts
        WHERE resolved = false
        GROUP BY severity`,
    );

    const chips: Record<string, number> = {};
    rows.forEach((row) => {
      chips[String(row.severity ?? "unknown")] = Number(row.count ?? 0);
    });

    return ok({
      chips,
      total: Object.values(chips).reduce((a, b) => a + b, 0),
    });
  } catch (err) {
    console.error("admin/miniseveritychips GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load severity chips.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

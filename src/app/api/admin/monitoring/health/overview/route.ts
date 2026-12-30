// src/app/api/admin/monitoring/health/overview/route.ts
// GET /api/admin/monitoring/health/overview — health overview for admin.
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
      `SELECT status, count(*) as count FROM public.health_checks GROUP BY status`
    ).catch(() => ({ rows: [] }));

    return ok({
      health: rows,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("admin/monitoring/health/overview GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load health overview.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

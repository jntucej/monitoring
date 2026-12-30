// src/app/api/sysadmin/autonomous-monitoring/route.ts
// GET /api/sysadmin/autonomous-monitoring — autonomous monitoring data.
// Sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, service_name, status, last_check, issues
       FROM public.autonomous_monitoring
       ORDER BY last_check DESC`
    ).catch(() => ({ rows: [] }));

    return ok({
      monitors: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("sysadmin/autonomous-monitoring GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load autonomous monitoring.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin"],
});

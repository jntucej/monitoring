// src/app/api/admin/monitoring/route.ts
// GET /api/admin/monitoring — system monitoring overview for admin composite modules.
// Admin/sysadmin only. Aggregates health, alerts, and activity metrics.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const [health, alerts, activity] = await Promise.all([
      query(`SELECT status, count(*) as count FROM public.health_checks GROUP BY status`)
        .catch(() => ({ rows: [] })),
      query(`SELECT severity, count(*) as count FROM public.alerts WHERE resolved = false GROUP BY severity`)
        .catch(() => ({ rows: [] })),
      query(`SELECT action, count(*) as count FROM public.activity_log WHERE created_at > now() - interval '24 hours' GROUP BY action`)
        .catch(() => ({ rows: [] })),
    ]);

    return ok({
      health: health.rows,
      alerts: alerts.rows,
      activity: activity.rows,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("admin/monitoring GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load monitoring overview.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});

// src/app/api/admin/monitoring/route.ts
// GET /api/admin/monitoring
//   - with ?queryId=... → named Prometheus query proxy used by sysadmin CEJOS panels
//   - without queryId → system monitoring overview for the admin monitoring page.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { promQuery, promQueryRange } from "@/lib/cejos";
import { getNamedQuery } from "@/lib/monitoring/registry";

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const queryId = req.nextUrl.searchParams.get("queryId");

  if (queryId) {
    const named = getNamedQuery(queryId);
    if (!named) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "UNKNOWN_QUERY", message: `No registry entry for '${queryId}'` },
        },
        { status: 404 },
      );
    }
    try {
      let result;
      if (named.type === "range") {
        const start = req.nextUrl.searchParams.get("start");
        const end = req.nextUrl.searchParams.get("end");
        const step = req.nextUrl.searchParams.get("step") || "30s";
        if (!start || !end) {
          return NextResponse.json(
            {
              success: false,
              error: { code: "MISSING_RANGE", message: "start and end required" },
            },
            { status: 400 },
          );
        }
        result = await promQueryRange(named.query, start, end, step);
      } else {
        result = await promQuery(named.query);
      }
      return NextResponse.json({ success: true, data: result.data });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const code = message === "QUERY_NOT_ALLOWED" ? "QUERY_NOT_ALLOWED" : "MONITORING_ERROR";
      return NextResponse.json(
        { success: false, error: { code, message } },
        { status: code === "QUERY_NOT_ALLOWED" ? 400 : 502 },
      );
    }
  }

  try {
    const [health, alerts, activity] = await Promise.all([
      query(
        `SELECT COALESCE(last_status, 'unknown') AS status, count(*)::int AS count
           FROM public.worker_job_heartbeats
          GROUP BY last_status`,
      ),
      query(
        `SELECT severity AS status, severity, count(*)::int AS count
           FROM public.alerts
          WHERE resolved = false
          GROUP BY severity`,
      ),
      query(
        `SELECT action AS status, action, count(*)::int AS count
           FROM public.audit_logs
          WHERE timestamp > now() - interval '24 hours'
          GROUP BY action
          ORDER BY count DESC
          LIMIT 20`,
      ),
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

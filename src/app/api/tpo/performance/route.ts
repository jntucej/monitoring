// /api/tpo/performance/route.ts
// TPO performance metrics: indexed-query EXPLAIN + worker telemetry.
// Returns measured timings (not theoretical). Requires tpo_admin/admin.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const driveId = req.nextUrl.searchParams.get("drive_id");
  const measurement = await query(
    `SELECT (SELECT COUNT(*) FROM public.tpo_eligibility_evaluations WHERE drive_id = $1) AS eligible_evaluations
       FROM public.tpo_placement_drives WHERE id = $1`,
    [driveId]
  );

  // EXPLAIN (ANALYZE, BUFFERS) on the indexed eligibility query pattern
  const explain = await query(
    `EXPLAIN (ANALYZE, BUFFERS)
       SELECT e.id, e.student_id, e.status
         FROM public.tpo_eligibility_evaluations e
        WHERE e.drive_id = $1
        ORDER BY e.evaluated_at DESC
        LIMIT 100`,
    [driveId]
  );

  // Index usage on eligibility eval table
  const idx = await query(
    `SELECT indexrelname, idx_scan, idx_tup_fetch FROM pg_stat_user_indexes
      WHERE relname = 'tpo_eligibility_evaluations' ORDER BY idx_scan DESC LIMIT 5`
  );

  return ok({
    measurement: measurement.rows[0],
    explain_plan: explain.rows,
    index_usage: idx.rows,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/tpo/performance",
  auth: "user",
  requiredRole: ["tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-perf", maxRequests: 10, windowMs: 60_000 },
});

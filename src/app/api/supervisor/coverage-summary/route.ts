import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/** GET /api/supervisor/coverage-summary — guard post coverage for Gantt strip. */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const gate = new URL(req.url).searchParams.get("gate");
  const rows = await query(
    `SELECT location_id, scheduled_start::text, scheduled_end::text, actual_check_in::text,
            actual_check_out::text, covered_mins, uncovered_mins, status
     FROM public.guard_post_coverage_logs
     WHERE ($1::text IS NULL OR location_id = $1)
     ORDER BY scheduled_start DESC LIMIT 500`,
    [gate],
  ).catch(() => ({ rows: [] }));
  return ok({ rows: rows.rows, freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
}

export const GET = withAuthorization(handleGet, {});

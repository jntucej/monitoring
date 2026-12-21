import { NextRequest } from "next/server";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import { log } from "@/lib/log";

/**
 * GET /api/policy/verification-runs — the dry-run/lint ledger.
 *
 * Hydrates the /control-studio Policy & CI/CD view: the last N
 * policy_verification_runs with their verdicts + violations. Read-only,
 * sysadmin + admin.
 *
 * Query params:
 *   ?policy_table=<one of the 4 versioned tables>
 *   ?verdict=PASS|FAIL     (default: all)
 *   ?limit=<1..100>        (default: 50)
 */
async function handleGet(req: NextRequest, _ctx: { auth: unknown }): Promise<Response> {
  const policyTable = req.nextUrl.searchParams.get("policy_table");
  const verdict = req.nextUrl.searchParams.get("verdict");
  const limitRaw = Number(req.nextUrl.searchParams.get("limit") ?? "50");
  const limit = Math.min(Math.max(limitRaw, 1), 100);

  const where: string[] = [];
  const params: unknown[] = [];
  if (policyTable) {
    params.push(policyTable);
    where.push(`pvr.policy_table = $${params.length}`);
  }
  if (verdict) {
    params.push(verdict);
    where.push(`pvr.verdict = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  params.push(limit);
  const { rows } = await query(
    `SELECT pvr.id, pvr.policy_table, pvr.policy_id, pvr.target_status,
            pvr.verdict, pvr.violations, pvr.dry_run_diff,
            pvr.triggered_role, pvr.started_at, pvr.finished_at, pvr.duration_ms
       FROM public.policy_verification_runs pvr
       ${whereSql}
      ORDER BY pvr.started_at DESC
      LIMIT $${params.length}`,
    params
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });

  return ok({
    runs: rows,
    count: rows.length,
    meta: {
      policy_table: policyTable ?? "all",
      verdict: verdict ?? "all",
      limit,
      request_id: crypto.randomUUID(),
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: TIER.APP });

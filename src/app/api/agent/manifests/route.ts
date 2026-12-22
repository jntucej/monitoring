import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import { log } from "@/lib/log";

/**
 * GET /api/agent/manifests — the 48 logical agent manifest registry.
 *
 * Hydrates the /control-studio Agent Mesh view. Read-only, sysadmin + admin.
 * Returns the manifest rows grouped by division so the mesh can render 8
 * division clusters without a client-side group-by.
 *
 * Query params:
 *   ?division=control|data|execution|steward|owner|custodian|bridge|observer
 *   ?status=DRAFT|ACTIVE|ARCHIVED      (default: ACTIVE)
 */
async function handleGet(req: NextRequest, _ctx: { auth: unknown }): Promise<Response> {
  const division = req.nextUrl.searchParams.get("division");
  const status = req.nextUrl.searchParams.get("status") ?? "ACTIVE";

  const where: string[] = [`am.status = $1`];
  const params: unknown[] = [status];
  if (division) {
    params.push(division);
    where.push(`am.division = $${params.length}`);
  }

  const { rows } = await query(
    `SELECT am.agent_key, am.division, am.name, am.description,
            am.trigger_logic, am.allowed_actions, am.escalation_chain,
            am.status, am.trace_retention_days
       FROM public.agent_manifests am
      WHERE ${where.join(" AND ")}
      ORDER BY am.division, am.agent_key`,
    params
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });

  // Group by division so the Agent Mesh renders 8 clusters.
  const byDivision: Record<string, unknown[]> = {};
  for (const r of rows) {
    const d = (r as { division: string }).division;
    (byDivision[d] ??= []).push(r);
  }

  return ok({
    divisions: byDivision,
    count: rows.length,
    meta: {
      division: division ?? "all",
      status,
      request_id: crypto.randomUUID(),
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: TIER.APP });

import { NextRequest } from "next/server";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import { log } from "@/lib/log";

/**
 * GET /api/omniroute/usage — the model-gateway usage + cost ledger.
 *
 * Hydrates the /control-studio Task Timeline view: per-agent token spend
 * and the circuit-breaker state. Read-only, sysadmin + admin.
 *
 * Query params:
 *   ?agent_key=<manifest key>
 *   ?provider_key=<omniroute|openai|...>
 *   ?days=<1..365>   (default: 30)
 *
 * Returns the ledger rows + a per-agent rollup + the current
 * llm_circuit_state so the timeline can show which providers are in a
 * 60s-circuit-open deterministic-fallback window.
 */
async function handleGet(req: NextRequest, _ctx: { auth: unknown }): Promise<Response> {
  const agentKey = req.nextUrl.searchParams.get("agent_key");
  const providerKey = req.nextUrl.searchParams.get("provider_key");
  const daysRaw = Number(req.nextUrl.searchParams.get("days") ?? "30");
  const days = Math.min(Math.max(daysRaw, 1), 365);

  const where: string[] = [`oul.created_at >= NOW() - ($1 || ' days')::interval`];
  const params: unknown[] = [String(days)];
  if (agentKey) {
    params.push(agentKey);
    where.push(`oul.agent_key = $${params.length}`);
  }
  if (providerKey) {
    params.push(providerKey);
    where.push(`oul.provider_key = $${params.length}`);
  }
  const whereSql = where.join(" AND ");

  const { rows } = await query(
    `SELECT oul.id, oul.agent_key, oul.provider_key, oul.model,
            oul.circuit_open_at, oul.input_tokens, oul.output_tokens,
            oul.cost_cents, oul.created_at
       FROM public.omniroute_usage_ledger oul
      WHERE ${whereSql}
      ORDER BY oul.created_at DESC
      LIMIT 500`,
    params
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });

  // Per-agent rollup (sum tokens + cost, count calls).
  const rollupWhere: string[] = [`oul.created_at >= NOW() - ($1 || ' days')::interval`];
  const rollupParams: unknown[] = [String(days)];
  if (agentKey) {
    rollupParams.push(agentKey);
    rollupWhere.push(`oul.agent_key = $${rollupParams.length}`);
  }
  const { rows: rollupRows } = await query(
    `SELECT oul.agent_key,
            COUNT(*) AS call_count,
            SUM(oul.input_tokens) AS total_input_tokens,
            SUM(oul.output_tokens) AS total_output_tokens,
            SUM(oul.cost_cents) AS total_cost_cents
       FROM public.omniroute_usage_ledger oul
      WHERE ${rollupWhere.join(" AND ")}
      GROUP BY oul.agent_key
      ORDER BY total_cost_cents DESC`,
    rollupParams
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });

  // The circuit-breaker state (which providers are in the 60s deterministic
  // fallback window right now).
  const { rows: circuitRows } = await query(
    `SELECT provider_key, circuit_open, consecutive_failures,
            last_failure_at, half_open_probe_at
       FROM public.llm_circuit_state
      ORDER BY provider_key`
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });

  return ok({
    ledger: rows,
    per_agent: rollupRows,
    circuit_state: circuitRows,
    meta: {
      agent_key: agentKey ?? "all",
      provider_key: providerKey ?? "all",
      days,
      request_id: crypto.randomUUID(),
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: TIER.APP });

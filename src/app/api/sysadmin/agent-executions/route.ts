// src/app/api/sysadmin/agent-executions/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/sysadmin/agent-executions — list durable agent executions.
// GET /api/sysadmin/agent-executions?id=<uuid> — inspect one execution with
//   its full event log (the unified execution inspection record, §10).
//
// Read-only observability over public.agent_executions / agent_execution_events
// (migration 20290101000001). Gated sysadmin+admin (same boundary as the
// agent-traces reader). Payloads are redacted before they leave the server —
// raw prompts/responses are never returned (the repository already refuses to
// store them; this is defence in depth).
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { redact } from "@/lib/agent/execution/repository";
import type { AuthContext } from "@/lib/authContext";

const EXECUTION_COLUMNS = `
  id, agent_key, agent_category, task_id, parent_execution_id, root_execution_id,
  trace_request_id, correlation_id, initiated_by_user_id, initiated_by_role,
  department_id, desired_state, observed_state,
  budget_tokens, budget_tool_calls, budget_runtime_ms, budget_delegation_depth,
  tokens_used, cost_used, tool_calls_used, single_use, consumed_at,
  model_profile_key, provider_key, approval_id,
  started_at, finished_at, error_code, error_message, created_at, updated_at`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const dbOpts = { currentUserId: auth.userId, currentRole: auth.role };

  // ── Single-execution inspection ──
  if (id) {
    if (!UUID_RE.test(id)) {
      return fail("BAD_REQUEST", "id must be a UUID.", 400);
    }
    const res = await query(
      `SELECT ${EXECUTION_COLUMNS} FROM public.agent_executions WHERE id = $1`,
      [id],
      dbOpts,
    );
    const execution = res.rows[0];
    if (!execution) {
      return fail("NOT_FOUND", `No execution with id ${id}.`, 404);
    }

    const events = await query(
      `SELECT seq, event_type, from_state, to_state, payload, created_at
         FROM public.agent_execution_events
        WHERE execution_id = $1
        ORDER BY seq ASC`,
      [id],
      dbOpts,
    );

    return ok({
      execution: redact(execution),
      events: events.rows.map((e) => ({ ...e, payload: redact(e.payload) })),
    });
  }

  // ── List ──
  const limitRaw = Number(url.searchParams.get("limit") ?? "50");
  const limit = Number.isInteger(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 50;
  const stateFilter = url.searchParams.get("state");
  const agentFilter = url.searchParams.get("agent");

  const params: unknown[] = [limit];
  let where = "";
  if (stateFilter) {
    params.push(stateFilter);
    where += ` AND observed_state = $${params.length}`;
  }
  if (agentFilter) {
    params.push(agentFilter);
    where += ` AND agent_key = $${params.length}`;
  }

  const res = await query(
    `SELECT ${EXECUTION_COLUMNS}
       FROM public.agent_executions
      WHERE TRUE ${where}
      ORDER BY created_at DESC
      LIMIT $1`,
    params,
    dbOpts,
  );

  return ok({
    executions: res.rows.map((r) => redact(r)),
    count: res.rows.length,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin", "admin"],
});
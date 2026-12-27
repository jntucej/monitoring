/**
 * agent-execution/kill-switch.ts — control-plane kill switch (§5).
 *
 * Engages a global or agent-specific kill switch and drives ACTIVE executions
 * toward cancellation. Honesty rules (the directive is explicit):
 *   - Engaging the switch records the initiating administrator + reason.
 *   - It prevents NEW admission (the admission gate reads the switch).
 *   - It signals cancellation to active executions by moving their DESIRED
 *     state to 'cancelling' — the control plane's intent.
 *   - It does NOT report an execution as stopped merely because a DB row
 *     changed. Observed termination is only confirmed when the execution plane
 *     (dispatcher worker) actually transitions the execution to 'cancelled'.
 *     This service therefore reports the OBSERVED termination rate and leaves
 *     executions whose workers never acknowledged as UNRESOLVED.
 *
 * The switch state itself lives in automation_controls (existing table, reused
 * — no parallel store), keyed agent_execution_kill_switch /
 * agent_kill_switch_<agentKey>.
 */
import { query, withTransaction } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import { log } from "@/lib/log";

export class KillSwitchError extends Error {
  constructor(
    message: string,
    public readonly code: "NOT_FOUND" | "DB_ERROR" | "INVALID_AGENT",
  ) {
    super(message);
    this.name = "KillSwitchError";
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface KillSwitchStatus {
  scope: "global" | "agent";
  agentKey?: string;
  /** true when the switch is ENGAGED (admission blocked). */
  engaged: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  reason: string | null;
}

export interface TerminationReport {
  /** Executions the control plane asked to cancel (desired_state='cancelling'). */
  cancellationRequested: number;
  /** Executions the execution plane actually confirmed cancelled (observed). */
  terminationConfirmed: number;
  /** Requested but NOT yet confirmed — workers have not acknowledged. */
  unresolved: number;
  /** Per-execution detail for the unresolved set (capped). */
  unresolvedExecutions: Array<{ id: string; agentKey: string; observedState: string }>;
}

function controlName(scope: "global" | "agent", agentKey?: string): string {
  if (scope === "global") return "agent_execution_kill_switch";
  if (!agentKey || !/^[a-z0-9_-]{1,128}$/i.test(agentKey)) {
    throw new KillSwitchError(`invalid agent key for kill switch: ${String(agentKey)}`, "INVALID_AGENT");
  }
  return `agent_kill_switch_${agentKey}`;
}

/** Read the current kill-switch status for a scope. */
export async function getKillSwitchStatus(
  scope: "global" | "agent",
  agentKey?: string,
): Promise<KillSwitchStatus> {
  const name = controlName(scope, agentKey);
  const res = await query<{ enabled: boolean; disabled_at: string | null; disabled_by: string | null; reason: string | null }>(
    `SELECT enabled, disabled_at, disabled_by, reason
       FROM public.automation_controls WHERE name = $1`,
    [name],
  );
  const row = res.rows[0];
  if (!row) {
    // Absent control → not engaged (no switch configured yet).
    return { scope, agentKey, engaged: false, updatedAt: null, updatedBy: null, reason: null };
  }
  return {
    scope,
    agentKey,
    engaged: row.enabled === false,
    updatedAt: row.disabled_at ?? null,
    updatedBy: row.disabled_by ?? null,
    reason: row.reason ?? null,
  };
}

/**
 * Engage (or disengage) a kill switch. Records the initiating administrator +
 * reason, and when engaging, signals cancellation to every active execution in
 * scope by moving their DESIRED state to 'cancelling'.
 */
export async function setKillSwitch(
  scope: "global" | "agent",
  engaged: boolean,
  agentKey: string | undefined,
  actor: { userId: string; role: string },
  reason: string,
): Promise<{ status: KillSwitchStatus; cancellationRequested: number }> {
  const name = controlName(scope, agentKey);
  if (!reason || reason.trim().length === 0) {
    throw new KillSwitchError("a reason is required to operate the kill switch", "DB_ERROR");
  }
  // disabled_by is a UUID FK to users(id); a non-UUID actor id (tests, system)
  // is stored as NULL rather than violating the FK.
  const actorUserId = UUID_RE.test(actor.userId) ? actor.userId : null;

  return withTransaction(async (client) => {
    // Upsert the control row. automation_controls uses `name` as the key.
    // Columns match the real schema: name, enabled, reason, disabled_by,
    // disabled_at (migration 20270105000004_dr_automation_controls.sql).
    const upserted = await client.query(
      `INSERT INTO public.automation_controls (name, enabled, reason, disabled_by, disabled_at)
       VALUES ($1, $2, $3, $4::uuid, CASE WHEN $2 = FALSE THEN NOW() ELSE NULL END)
       ON CONFLICT (name) DO UPDATE SET
         enabled = EXCLUDED.enabled,
         reason = EXCLUDED.reason,
         disabled_by = EXCLUDED.disabled_by,
         disabled_at = EXCLUDED.disabled_at
       RETURNING enabled, disabled_at, disabled_by, reason`,
      [name, !engaged, reason.trim(), actorUserId],
    );
    if (upserted.rowCount !== 1) {
      throw new KillSwitchError("kill-switch control upsert affected 0 rows", "DB_ERROR");
    }
    const row = upserted.rows[0];

    // When engaging, signal cancellation to active executions in scope.
    let cancellationRequested = 0;
    if (engaged) {
      const scopeClause = scope === "global" ? "" : " AND agent_key = $2";
      const params: unknown[] = scope === "global" ? [] : [agentKey];
      const signaled = await client.query(
        `UPDATE public.agent_executions
            SET desired_state = 'cancelling', updated_at = NOW()
          WHERE observed_state IN ('queued','starting','running','waiting_approval','paused')
            AND desired_state <> 'cancelling' ${scopeClause}`,
        params,
      );
      cancellationRequested = signaled.rowCount ?? 0;

      // Record an event on each signaled execution so the cancellation intent
      // is inspectable in the execution log.
      if (cancellationRequested > 0) {
        const eventClause = scope === "global" ? "" : " AND agent_key = $3";
        const eventParams: unknown[] =
          scope === "global"
            ? [`kill switch engaged: ${reason.trim()}`, actor.userId]
            : [`kill switch engaged: ${reason.trim()}`, actor.userId, agentKey];
        await client.query(
          `INSERT INTO public.agent_execution_events (execution_id, seq, event_type, from_state, to_state, payload)
           SELECT e.id,
                  COALESCE(mx.max_seq, 0) + 1,
                  'state_change', e.observed_state, 'cancelling',
                  jsonb_build_object('reason', $1::text, 'plane', 'desired', 'initiated_by', $2::text)
             FROM public.agent_executions e
             LEFT JOIN (SELECT execution_id, MAX(seq) AS max_seq
                         FROM public.agent_execution_events
                        GROUP BY execution_id) mx ON mx.execution_id = e.id
            WHERE e.observed_state IN ('queued','starting','running','waiting_approval','paused')
              AND e.desired_state = 'cancelling' ${eventClause}`,
          eventParams,
        );
      }
    }

    return {
      status: {
        scope,
        agentKey,
        engaged: row.enabled === false,
        updatedAt: row.disabled_at ?? null,
        updatedBy: row.disabled_by ?? null,
        reason: row.reason ?? null,
      },
      cancellationRequested,
    };
  });
}

/**
 * Termination report for a scope: how many executions were asked to cancel,
 * how many the execution plane actually confirmed, and which remain UNRESOLVED.
 * Never reports success merely because a DB row changed.
 */
export async function getTerminationReport(
  scope: "global" | "agent",
  agentKey?: string,
): Promise<TerminationReport> {
  const scopeClause = scope === "global" ? "" : " AND agent_key = $1";
  const params: unknown[] = scope === "global" ? [] : [agentKey];

  const res = await query<{
    cancellation_requested: string;
    termination_confirmed: string;
    unresolved: string;
  }>(
    `SELECT
       COUNT(*) FILTER (WHERE desired_state = 'cancelling')::text AS cancellation_requested,
       COUNT(*) FILTER (WHERE desired_state = 'cancelling' AND observed_state = 'cancelled')::text AS termination_confirmed,
       COUNT(*) FILTER (WHERE desired_state = 'cancelling' AND observed_state <> 'cancelled')::text AS unresolved
     FROM public.agent_executions
     WHERE TRUE ${scopeClause}`,
    params,
  );
  const agg = res.rows[0];

  const unresolvedRes = await query<{ id: string; agent_key: string; observed_state: string }>(
    `SELECT id, agent_key, observed_state
       FROM public.agent_executions
      WHERE desired_state = 'cancelling' AND observed_state <> 'cancelled' ${scopeClause}
      ORDER BY created_at DESC
      LIMIT 50`,
    params,
  );

  return {
    cancellationRequested: Number(agg?.cancellation_requested ?? 0),
    terminationConfirmed: Number(agg?.termination_confirmed ?? 0),
    unresolved: Number(agg?.unresolved ?? 0),
    unresolvedExecutions: unresolvedRes.rows.map((r) => ({
      id: r.id,
      agentKey: r.agent_key,
      observedState: r.observed_state,
    })),
  };
}

/** Audit helper exported for the route layer. */
export { addAudit };
export { log };
export { UUID_RE };
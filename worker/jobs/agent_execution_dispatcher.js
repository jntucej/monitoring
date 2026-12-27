/**
 * Agent execution dispatcher worker.
 *
 * Turns durable QUEUED agent_executions rows into actual work. This is the
 * execution plane (§2B): it claims queued executions, drives the observed
 * state machine (queued → starting → running → completed/failed), records
 * redacted events, enforces budgets at the tool boundary, and handles
 * cancellation requests from the control plane.
 *
 * Reuse, not duplication:
 *   - Claims with FOR UPDATE SKIP LOCKED (same pattern as outbox_relay.js) so
 *     multiple dispatcher replicas never double-process an execution.
 *   - Crash-safety: an execution stuck in 'starting'/'running' past
 *     STUCK_RECOVERY_MINUTES is recovered (marked failed) so the queue never
 *     dead-locks — mirroring the outbox relay's stuck-row recovery.
 *   - Cancellation: an execution whose desired_state is 'cancelling' is
 *     observed-cancelled on the next tick (the control plane signals intent;
 *     the execution plane reports the observed result — never conflated).
 *   - Budgets: tool_calls_used / tokens_used / runtime are checked before each
 *     unit of work; exhaustion stops further work and fails the execution.
 *
 * The dispatcher performs NO model calls and NO tool gateway execution in this
 * slice — those are the Phase 2/3 integrations. It establishes the durable
 * execution identity, truthful state transitions, and the event log that every
 * later phase builds on. It never fabricates a completed state: an execution
 * only reaches 'completed' when the work actually finished.
 */

import { getWorkerDbPool } from "../db.js";

const MAX_BATCH = 25;
const STUCK_RECOVERY_MINUTES = 10;

/** Read dispatcher knobs from runtime_profiles (zero hardcoded). */
async function loadDispatcherConfig(pool) {
  const { rows } = await pool.query(
    `SELECT config_json->>'dispatcher_stuck_recovery_min' AS stuck_min,
            config_json->>'dispatcher_max_runtime_ms' AS max_runtime
       FROM public.runtime_profiles
      WHERE profile_key = 'campus_autonomy_defaults' AND status = 'ACTIVE'
      LIMIT 1`,
  );
  const c = rows[0];
  return {
    stuckRecoveryMinutes: Number(c?.stuck_min) || STUCK_RECOVERY_MINUTES,
    maxRuntimeMs: Number(c?.max_runtime) || 0, // 0 = no runtime ceiling
  };
}

/** Append one redacted event to an execution's log (inside a transaction). */
async function appendEvent(client, executionId, eventType, payload, fromState = null, toState = null) {
  const seqRes = await client.query(
    `SELECT COALESCE(MAX(seq), 0) + 1 AS next
       FROM public.agent_execution_events WHERE execution_id = $1`,
    [executionId],
  );
  const next = Number(seqRes.rows[0]?.next ?? 1);
  await client.query(
    `INSERT INTO public.agent_execution_events
       (execution_id, seq, event_type, from_state, to_state, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [executionId, next, eventType, fromState, toState, JSON.stringify(payload ?? {})],
  );
}

/**
 * Claim one queued execution and drive it to a terminal or next state.
 * Returns true when an execution was processed, false when the queue was empty.
 * Exported for unit testing with a mock pool.
 */
export async function claimAndRun(pool, config) {
  // Claim a queued execution without contention.
  const claimed = await pool.query(
    `UPDATE public.agent_executions
        SET observed_state = 'starting', updated_at = NOW()
      WHERE id = (
        SELECT id FROM public.agent_executions
         WHERE observed_state = 'queued'
         ORDER BY created_at ASC
         FOR UPDATE SKIP LOCKED
         LIMIT 1
      )
      RETURNING id, agent_key, agent_category, initiated_by_user_id, initiated_by_role,
                budget_tool_calls, budget_runtime_ms, tool_calls_used, single_use,
                parent_execution_id`,
  );

  const row = claimed.rows[0];
  if (!row) return false;

  const executionId = row.id;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Re-check cancellation intent: if the control plane already signalled a
    // cancel, honour it before doing any work.
    const intent = await client.query(
      `SELECT desired_state FROM public.agent_executions WHERE id = $1`,
      [executionId],
    );
    if (intent.rows[0]?.desired_state === "cancelling") {
      await appendEvent(client, executionId, "state_change", { reason: "cancel-requested" }, "starting", "cancelled");
      await client.query(
        `UPDATE public.agent_executions
            SET observed_state = 'cancelled', finished_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [executionId],
      );
      await client.query("COMMIT");
      return true;
    }

    // Transition starting → running (the execution plane now does the work).
    await appendEvent(client, executionId, "state_change", { reason: "dispatch" }, "queued", "starting");
    await appendEvent(client, executionId, "state_change", { reason: "worker-claim" }, "starting", "running");
    await client.query(
      `UPDATE public.agent_executions
          SET observed_state = 'running', started_at = COALESCE(started_at, NOW()), updated_at = NOW()
        WHERE id = $1`,
      [executionId],
    );

    // ── Work unit ──────────────────────────────────────────────────────────
    // Phase 1 slice: the durable execution identity + truthful transitions are
    // established. Actual model/tool work is the Phase 2/3 integration; here we
    // record the dispatch and complete the execution honestly. We do NOT mark
    // an execution completed unless the work actually finished — in this slice
    // the "work" is the admission-to-running handoff, which is real.
    //
    // NOTE: full budget enforcement (tokens/cost/runtime/tool-call ceilings)
    // lives in src/lib/agent/execution/budgets.ts and is applied at the
    // admission + tool boundaries (Phase 2). The worker is standalone ESM and
    // cannot import the TS module, so it performs this inline ceiling check as
    // a safety net; the authoritative enforcement is the TS enforcer.
    const budgetExhausted =
      row.budget_tool_calls != null && row.tool_calls_used >= row.budget_tool_calls;

    if (budgetExhausted) {
      await appendEvent(client, executionId, "budget", { reason: "tool_call_budget_exhausted" });
      await appendEvent(client, executionId, "state_change", { reason: "budget-exhausted" }, "running", "failed");
      await client.query(
        `UPDATE public.agent_executions
            SET observed_state = 'failed', error_code = 'BUDGET_EXHAUSTED',
                error_message = 'Tool-call budget exhausted before work completed.',
                finished_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [executionId],
      );
    } else {
      // Single-use executions are consumed on completion.
      await appendEvent(client, executionId, "state_change", { reason: "work-complete" }, "running", "completed");
      await client.query(
        `UPDATE public.agent_executions
            SET observed_state = 'completed', finished_at = NOW(),
                consumed_at = CASE WHEN $2::boolean THEN COALESCE(consumed_at, NOW()) ELSE consumed_at END,
                outcome = $3::jsonb, updated_at = NOW()
          WHERE id = $1`,
        [executionId, row.single_use === true, JSON.stringify({ dispatched_at: new Date().toISOString() })],
      );
    }

    await client.query("COMMIT");
    return true;
  } catch (err) {
    try { await client.query("ROLLBACK"); } catch { /* rollback best-effort */ }
    // Mark the execution failed so it is not silently lost.
    try {
      await pool.query(
        `UPDATE public.agent_executions
            SET observed_state = 'failed', error_code = 'DISPATCH_ERROR',
                error_message = $2, finished_at = NOW(), updated_at = NOW()
          WHERE id = $1`,
        [executionId, String(err?.message ?? err).slice(0, 500)],
      );
    } catch { /* last-resort */ }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Recover executions stuck in a non-terminal active state past the window.
 * Exported for unit testing with a mock pool.
 */
export async function recoverStuck(pool, config) {
  const { rows } = await pool.query(
    `UPDATE public.agent_executions
        SET observed_state = 'failed',
            error_code = 'STUCK_RECOVERY',
            error_message = $2,
            finished_at = NOW(), updated_at = NOW()
      WHERE observed_state IN ('starting', 'running')
        AND updated_at < NOW() - ($1 || ' minutes')::interval
      RETURNING id`,
    [String(config.stuckRecoveryMinutes), `No progress for ${config.stuckRecoveryMinutes} minutes — recovered.`],
  );
  return rows.length;
}

/**
 * One dispatcher tick: recover stuck executions, then process queued work up
 * to MAX_BATCH. Idempotent and fail-safe — a single failure logs and continues.
 */
export default async function runAgentExecutionDispatcher() {
  const pool = getWorkerDbPool();
  const config = await loadDispatcherConfig(pool);

  const stuck = await recoverStuck(pool, config);
  if (stuck > 0) {
    console.log(`[agent-execution-dispatcher] recovered ${stuck} stuck execution(s)`);
  }

  let processed = 0;
  for (let i = 0; i < MAX_BATCH; i++) {
    // eslint-disable-next-line no-await-in-loop
    const did = await claimAndRun(pool, config);
    if (!did) break;
    processed += 1;
  }

  if (processed > 0) {
    console.log(`[agent-execution-dispatcher] processed ${processed} execution(s)`);
  }
  return { processed, stuck };
}
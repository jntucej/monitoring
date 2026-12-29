/**
 * agent-execution/repository.ts — persistence adapter for durable agent
 * executions (Phase 1 vertical slice).
 *
 * Owns all SQL against public.agent_executions / public.agent_execution_events
 * (migration 20290101000001_agent_executions.sql). The admission service and
 * the worker talk to the database only through this module.
 *
 * Honesty rules (§12):
 *   - every mutation checks affected-row counts and reports the truth,
 *   - state transitions are validated against the state machine BEFORE write,
 *   - desired_state (control plane) and observed_state (execution plane) are
 *     updated independently and never conflated,
 *   - event payloads are redacted (callers must not pass raw prompt/response).
 */
import { randomUUID } from "node:crypto";
import { query, withTransaction } from "@/lib/postgres";
import {
  assertTransition,
  canCancel,
  isTerminal,
  isExecutionState,
  type ExecutionState,
} from "./state-machine";

/** Agent categories the control plane recognises. */
export type AgentCategory = "role" | "task" | "review" | "coordinator" | "privileged" | "single_use";

export interface ExecutionBudget {
  tokens?: number | null;
  costNuc?: number | null;
  toolCalls?: number | null;
  runtimeMs?: number | null;
  delegationDepth?: number;
}

export interface CreateExecutionInput {
  agentKey: string;
  agentCategory: AgentCategory;
  taskId?: string | null;
  parentExecutionId?: string | null;
  rootExecutionId?: string | null;
  traceRequestId?: string | null;
  correlationId?: string | null;
  initiatedByUserId: string;
  initiatedByRole: string;
  departmentId?: string | null;
  scopeFilter?: Record<string, unknown>;
  budget?: ExecutionBudget;
  singleUse?: boolean;
  modelProfileKey?: string | null;
  providerKey?: string | null;
  /** Initial observed state (defaults to 'queued' — admission enqueues). */
  initialState?: ExecutionState;
}

export interface AgentExecutionRow {
  id: string;
  agent_key: string;
  agent_category: AgentCategory;
  task_id: string | null;
  parent_execution_id: string | null;
  root_execution_id: string | null;
  trace_request_id: string | null;
  correlation_id: string | null;
  initiated_by_user_id: string;
  initiated_by_role: string;
  department_id: string | null;
  scope_filter: Record<string, unknown>;
  desired_state: ExecutionState;
  observed_state: ExecutionState;
  budget_tokens: number | null;
  budget_cost_nuc: string | null;
  budget_tool_calls: number | null;
  budget_runtime_ms: number | null;
  budget_delegation_depth: number;
  tokens_used: number;
  cost_used: string;
  tool_calls_used: number;
  single_use: boolean;
  consumed_at: string | null;
  model_profile_key: string | null;
  provider_key: string | null;
  approval_id: string | null;
  started_at: string | null;
  finished_at: string | null;
  error_code: string | null;
  error_message: string | null;
  outcome: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export class ExecutionRepositoryError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "NOT_FOUND"
      | "INVALID_STATE"
      | "SINGLE_USE_CONSUMED"
      | "DUPLICATE_TASK"
      | "DB_ERROR",
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "ExecutionRepositoryError";
  }
}

const EXECUTION_COLUMNS = `
  id, agent_key, agent_category, task_id, parent_execution_id, root_execution_id,
  trace_request_id, correlation_id, initiated_by_user_id, initiated_by_role,
  department_id, scope_filter, desired_state, observed_state,
  budget_tokens, budget_cost_nuc, budget_tool_calls, budget_runtime_ms,
  budget_delegation_depth, tokens_used, cost_used, tool_calls_used,
  single_use, consumed_at, model_profile_key, provider_key, approval_id,
  started_at, finished_at, error_code, error_message, outcome, created_at, updated_at`;

/** Insert a durable execution record + its first event, atomically. */
export async function createExecution(input: CreateExecutionInput): Promise<AgentExecutionRow> {
  const id = randomUUID();
  const initial = input.initialState ?? "queued";
  if (!isExecutionState(initial)) {
    throw new ExecutionRepositoryError(`invalid initial state: ${String(initial)}`, "INVALID_STATE");
  }

  return withTransaction(async (client) => {
    const inserted = await client.query<AgentExecutionRow>(
      `INSERT INTO public.agent_executions (
         id, agent_key, agent_category, task_id, parent_execution_id, root_execution_id,
         trace_request_id, correlation_id, initiated_by_user_id, initiated_by_role,
         department_id, scope_filter, desired_state, observed_state,
         budget_tokens, budget_cost_nuc, budget_tool_calls, budget_runtime_ms,
         budget_delegation_depth, single_use, model_profile_key, provider_key
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $13,
         $14, $15, $16, $17, $18, $19, $20, $21
       ) RETURNING ${EXECUTION_COLUMNS}`,
      [
        id,
        input.agentKey,
        input.agentCategory,
        input.taskId ?? null,
        input.parentExecutionId ?? null,
        input.rootExecutionId ?? null,
        input.traceRequestId ?? null,
        input.correlationId ?? null,
        input.initiatedByUserId,
        input.initiatedByRole,
        input.departmentId ?? null,
        JSON.stringify(input.scopeFilter ?? {}),
        initial,
        input.budget?.tokens ?? null,
        input.budget?.costNuc ?? null,
        input.budget?.toolCalls ?? null,
        input.budget?.runtimeMs ?? null,
        input.budget?.delegationDepth ?? 0,
        input.singleUse ?? false,
        input.modelProfileKey ?? null,
        input.providerKey ?? null,
      ],
    );

    if (inserted.rowCount !== 1 || !inserted.rows[0]) {
      throw new ExecutionRepositoryError("execution insert affected 0 rows", "DB_ERROR");
    }

    // First event: the admission.
    await appendEvent(client, id, {
      eventType: "state_change",
      fromState: null,
      toState: initial,
      payload: { reason: "admission" },
    });

    return inserted.rows[0];
  });
}

/** Load one execution by id. Returns null when absent. */
export async function getExecution(id: string): Promise<AgentExecutionRow | null> {
  const res = await query<AgentExecutionRow>(
    `SELECT ${EXECUTION_COLUMNS} FROM public.agent_executions WHERE id = $1`,
    [id],
  );
  return res.rows[0] ?? null;
}

/**
 * Transition the OBSERVED state (execution plane reporting reality). Validates
 * against the state machine, checks affected rows, and appends a state_change
 * event — all atomically. Idempotent for cancellation.
 */
export async function transitionObservedState(
  id: string,
  to: ExecutionState,
  opts: { reason?: string; errorCode?: string | null; errorMessage?: string | null; outcome?: Record<string, unknown> | null } = {},
): Promise<AgentExecutionRow> {
  return withTransaction(async (client) => {
    const current = await client.query<AgentExecutionRow>(
      `SELECT ${EXECUTION_COLUMNS} FROM public.agent_executions WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const row = current.rows[0];
    if (!row) {
      throw new ExecutionRepositoryError(`execution not found: ${id}`, "NOT_FOUND");
    }

    // Idempotent cancellation: already cancelled → no-op success.
    if (row.observed_state === "cancelled" && to === "cancelled") {
      return row;
    }

    // Cancellation from a terminal (non-cancelled) state is too late.
    if (to === "cancelled" && !canCancel(row.observed_state)) {
      throw new ExecutionRepositoryError(
        `cannot cancel execution in terminal state ${row.observed_state}`,
        "INVALID_STATE",
      );
    }

    // All other transitions must be legal.
    assertTransition(row.observed_state, to);

    const finished = isTerminal(to);
    const updated = await client.query<AgentExecutionRow>(
      `UPDATE public.agent_executions
          SET observed_state = $2,
              started_at = COALESCE(started_at, CASE WHEN $3::boolean THEN NOW() ELSE started_at END),
              finished_at = CASE WHEN $3::boolean THEN NOW() ELSE finished_at END,
              error_code = COALESCE($4, error_code),
              error_message = COALESCE($5, error_message),
              outcome = COALESCE($6::jsonb, outcome),
              consumed_at = CASE WHEN $7::boolean THEN COALESCE(consumed_at, NOW()) ELSE consumed_at END,
              updated_at = NOW()
        WHERE id = $1
        RETURNING ${EXECUTION_COLUMNS}`,
      [
        id,
        to,
        finished,
        opts.errorCode ?? null,
        opts.errorMessage ?? null,
        opts.outcome ? JSON.stringify(opts.outcome) : null,
        row.single_use && finished,
      ],
    );

    if (updated.rowCount !== 1 || !updated.rows[0]) {
      throw new ExecutionRepositoryError("state transition affected 0 rows", "DB_ERROR");
    }

    await appendEvent(client, id, {
      eventType: "state_change",
      fromState: row.observed_state,
      toState: to,
      payload: { reason: opts.reason ?? null },
    });

    return updated.rows[0];
  });
}

/** Transition the DESIRED state (control plane intent). Separate from observed. */
export async function transitionDesiredState(
  id: string,
  to: ExecutionState,
  reason?: string,
): Promise<AgentExecutionRow> {
  return withTransaction(async (client) => {
    const current = await client.query<AgentExecutionRow>(
      `SELECT ${EXECUTION_COLUMNS} FROM public.agent_executions WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const row = current.rows[0];
    if (!row) {
      throw new ExecutionRepositoryError(`execution not found: ${id}`, "NOT_FOUND");
    }
    if (row.desired_state === to) return row; // idempotent
    assertTransition(row.desired_state, to);

    const updated = await client.query<AgentExecutionRow>(
      `UPDATE public.agent_executions
          SET desired_state = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING ${EXECUTION_COLUMNS}`,
      [id, to],
    );
    if (updated.rowCount !== 1 || !updated.rows[0]) {
      throw new ExecutionRepositoryError("desired-state update affected 0 rows", "DB_ERROR");
    }
    await appendEvent(client, id, {
      eventType: "state_change",
      fromState: row.desired_state,
      toState: to,
      payload: { reason: reason ?? null, plane: "desired" },
    });
    return updated.rows[0];
  });
}

/**
 * Request cancellation of an execution (control-plane intent). Sets the
 * DESIRED state to 'cancelling' so the dispatcher honours it on the next tick
 * and confirms the OBSERVED cancellation. This never claims the execution has
 * stopped — it records the intent; the execution plane reports the result.
 *
 * Returns the updated row, or null when the execution is absent. Throws
 * INVALID_STATE when the execution is already terminal in a way that makes
 * cancellation impossible (completed/failed/timed_out/expired).
 */
export async function requestCancellation(
  id: string,
  actor: { userId: string; reason?: string },
): Promise<AgentExecutionRow | null> {
  return withTransaction(async (client) => {
    const current = await client.query<AgentExecutionRow>(
      `SELECT ${EXECUTION_COLUMNS} FROM public.agent_executions WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const row = current.rows[0];
    if (!row) return null;

    // Already cancelled → idempotent no-op.
    if (row.observed_state === "cancelled" || row.desired_state === "cancelling") {
      return row;
    }
    // Cancellation from a terminal state is too late.
    if (!canCancel(row.observed_state)) {
      throw new ExecutionRepositoryError(
        `cannot cancel execution in terminal state ${row.observed_state}`,
        "INVALID_STATE",
      );
    }

    const updated = await client.query<AgentExecutionRow>(
      `UPDATE public.agent_executions
          SET desired_state = 'cancelling', updated_at = NOW()
        WHERE id = $1
        RETURNING ${EXECUTION_COLUMNS}`,
      [id],
    );
    if (updated.rowCount !== 1 || !updated.rows[0]) {
      throw new ExecutionRepositoryError("cancellation request affected 0 rows", "DB_ERROR");
    }
    await appendEvent(client, id, {
      eventType: "state_change",
      fromState: row.desired_state,
      toState: "cancelling",
      payload: { reason: actor.reason ?? "cancel requested", plane: "desired", initiated_by: actor.userId },
    });
    return updated.rows[0];
  });
}

/** Append one redacted event to the execution's log. */
export async function appendEvent(
  client: {
    query: {
      <R extends { [column: string]: any }>(sql: string, params?: unknown[]): Promise<{ rows: R[]; rowCount: number | null }>;
      (sql: string, params?: unknown[]): Promise<{ rowCount: number | null }>;
    };
  },
  executionId: string,
  event: {
    eventType: string;
    fromState?: string | null;
    toState?: string | null;
    payload?: Record<string, unknown>;
  },
): Promise<void> {
  // Monotonic per-execution sequence.
  const seqRes = await client.query<{ next: string }>(
    `SELECT COALESCE(MAX(seq), 0) + 1 AS next
       FROM public.agent_execution_events WHERE execution_id = $1`,
    [executionId],
  );
  const next = Number(seqRes.rows[0]?.next ?? 1);
  const res = await client.query(
    `INSERT INTO public.agent_execution_events
       (execution_id, seq, event_type, from_state, to_state, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      executionId,
      next,
      event.eventType,
      event.fromState ?? null,
      event.toState ?? null,
      JSON.stringify(event.payload ?? {}),
    ],
  );
  if (res.rowCount !== 1) {
    throw new ExecutionRepositoryError("event insert affected 0 rows", "DB_ERROR");
  }
}

/** Record a tool call against an execution (redacted payload only). */
export async function recordToolCall(
  executionId: string,
  toolName: string,
  status: "ok" | "denied" | "error",
  detail?: Record<string, unknown>,
): Promise<void> {
  await withTransaction(async (client) => {
    await appendEvent(client, executionId, {
      eventType: status === "denied" ? "tool_denied" : "tool_call",
      payload: { tool: toolName, status, ...(redact(detail ?? {}) as Record<string, unknown>) },
    });
    if (status !== "denied") {
      await client.query(
        `UPDATE public.agent_executions
            SET tool_calls_used = tool_calls_used + 1, updated_at = NOW()
          WHERE id = $1`,
        [executionId],
      );
    }
  });
}

/**
 * Recursively strip secret-looking keys from a payload before it is persisted
 * to the event log. Defence in depth: callers should already redact, but the
 * repository never trusts that a raw prompt/response reaches the DB.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[deep]";
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (/^(prompt|response|raw_prompt|raw_response|password|secret|token|api_key|authorization)$/i.test(k)) {
      out[k] = "[redacted]";
    } else {
      out[k] = redact(v, depth + 1);
    }
  }
  return out;
}
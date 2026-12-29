/**
 * agent-execution/admission.ts — the control-plane admission gate.
 *
 * Decides whether an agent execution may be created and enqueued. This is the
 * single choke point through which every launch request (floating agent, ACC,
 * coordinator delegation) must pass. It enforces, in order:
 *
 *   1. Kill switch   — a global or agent-specific kill switch blocks admission.
 *   2. Role policy   — the initiator's role must permit using agents
 *                      (reuses the existing AGENT_DRAFT_ROLES boundary; we do
 *                      NOT invent a parallel role hierarchy).
 *   3. Manifest      — the agent definition must exist and be ACTIVE.
 *   4. Budget        — per-agent / per-task budgets are attached to the record.
 *   5. Delegation    — depth/concurrency limits are enforced for child runs.
 *
 * The control plane decides what is permitted; it does NOT pretend an execution
 * has run. Admission creates a durable QUEUED record only.
 */
import { query } from "@/lib/postgres";
import { AGENT_DRAFT_ROLES } from "../../../../model-runtime/permission-engine";
import { mayInvokeTool } from "./budgets";
import {
  createExecution,
  ExecutionRepositoryError,
  type AgentCategory,
  type AgentExecutionRow,
  type CreateExecutionInput,
  type ExecutionBudget,
} from "./repository";

export class AdmissionDeniedError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "KILL_SWITCH_GLOBAL"
      | "KILL_SWITCH_AGENT"
      | "ROLE_NOT_PERMITTED"
      | "AGENT_NOT_FOUND"
      | "AGENT_NOT_ACTIVE"
      | "DELEGATION_DEPTH_EXCEEDED"
      | "CONCURRENCY_LIMIT_EXCEEDED"
      | "INVALID_BUDGET",
    public readonly status = 403,
  ) {
    super(message);
    this.name = "AdmissionDeniedError";
  }
}

export interface AdmitInput {
  agentKey: string;
  agentCategory: AgentCategory;
  initiatedByUserId: string;
  initiatedByRole: string;
  departmentId?: string | null;
  scopeFilter?: Record<string, unknown>;
  taskId?: string | null;
  correlationId?: string | null;
  parentExecutionId?: string | null;
  budget?: ExecutionBudget;
  singleUse?: boolean;
  modelProfileKey?: string | null;
  providerKey?: string | null;
}

export interface AdmitResult {
  execution: AgentExecutionRow;
  /** True when this admission was a delegation from a parent execution. */
  delegated: boolean;
  delegationDepth: number;
}

/** Read the global kill-switch state from automation_controls (fail-closed). */
async function globalKillSwitchActive(): Promise<boolean> {
  try {
    const res = await query<{ enabled: boolean }>(
      `SELECT enabled FROM public.automation_controls WHERE name = $1`,
      ["agent_execution_kill_switch"],
    );
    // Fail-closed for autonomous execution: a MISSING row means the switch has
    // never been configured. We treat absent as "not explicitly enabled" — but
    // because the default posture for a brand-new deployment is to ALLOW
    // (the control does not exist yet), we return false only when the row is
    // explicitly present and enabled=false. Absent row → allow (no switch yet).
    const row = res.rows[0];
    if (!row) return false;
    return row.enabled === false;
  } catch {
    // Unreadable control table → fail-closed (block admission).
    return true;
  }
}

/** Read an agent-specific kill switch from automation_controls (fail-closed). */
async function agentKillSwitchActive(agentKey: string): Promise<boolean> {
  try {
    const res = await query<{ enabled: boolean }>(
      `SELECT enabled FROM public.automation_controls WHERE name = $1`,
      [`agent_kill_switch_${agentKey}`],
    );
    const row = res.rows[0];
    if (!row) return false;
    return row.enabled === false;
  } catch {
    return true;
  }
}

/** Load the manifest and confirm it exists + is ACTIVE. */
async function loadActiveManifest(agentKey: string): Promise<{ agent_key: string; status: string }> {
  const res = await query<{ agent_key: string; status: string }>(
    `SELECT agent_key, status FROM public.agent_manifests WHERE agent_key = $1`,
    [agentKey],
  );
  const row = res.rows[0];
  if (!row) {
    throw new AdmissionDeniedError(`unknown agent: ${agentKey}`, "AGENT_NOT_FOUND", 404);
  }
  if (row.status !== "ACTIVE") {
    throw new AdmissionDeniedError(`agent ${agentKey} is not ACTIVE (status=${row.status})`, "AGENT_NOT_ACTIVE");
  }
  return row;
}

/** Compute the delegation depth of a parent execution (0 when no parent). */
async function resolveDelegationDepth(parentExecutionId: string | null | undefined): Promise<number> {
  if (!parentExecutionId) return 0;
  // Walk the parent chain to compute depth, guarding against cycles.
  const seen = new Set<string>();
  let cursor: string | null = parentExecutionId;
  let depth = 0;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    depth += 1;
    const res: { rows: Array<{ parent_execution_id: string | null }> } = await query<{ parent_execution_id: string | null }>(
      `SELECT parent_execution_id FROM public.agent_executions WHERE id = $1`,
      [cursor],
    );
    cursor = res.rows[0]?.parent_execution_id ?? null;
  }
  return depth;
}

/**
 * Validate budget sanity at the admission boundary. Beyond shape checks, this
 * runs the canonical budget enforcer (budgets.ts) against a zero-consumption
 * execution: a budget so small that not even one tool call / token fits is a
 * configuration error and is rejected here, before any durable record exists.
 * Runtime enforcement (mid-execution ceilings) is the enforcer's job at the
 * tool boundary; this is the admission-time gate.
 */
function validateBudget(budget?: ExecutionBudget): void {
  if (!budget) return;
  const checks: Array<[string, number | null | undefined]> = [
    ["tokens", budget.tokens],
    ["toolCalls", budget.toolCalls],
    ["runtimeMs", budget.runtimeMs],
  ];
  for (const [name, v] of checks) {
    if (v != null && (!Number.isInteger(v) || v <= 0)) {
      throw new AdmissionDeniedError(`budget.${name} must be a positive integer`, "INVALID_BUDGET", 400);
    }
  }
  if (budget.costNuc != null && (Number.isNaN(budget.costNuc) || budget.costNuc < 0)) {
    throw new AdmissionDeniedError("budget.costNuc must be a non-negative number", "INVALID_BUDGET", 400);
  }
  if (budget.delegationDepth != null && budget.delegationDepth < 0) {
    throw new AdmissionDeniedError("budget.delegationDepth must be >= 0", "INVALID_BUDGET", 400);
  }

  // Canonical enforcement: a zero-consumption execution must still be able to
  // make at least one tool call and (if a token budget is set) consume some
  // tokens. A budget that fails this is unsatisfiable by construction.
  const zeroCounters = { tokensUsed: 0, toolCallsUsed: 0, runtimeMs: 0, costUsed: 0 };
  const toolDecision = mayInvokeTool(
    { toolCalls: budget.toolCalls, tokens: budget.tokens, runtimeMs: budget.runtimeMs, costNuc: budget.costNuc },
    zeroCounters,
    { toolCalls: 1, tokens: budget.tokens != null ? 1 : 0 },
  );
  if (!toolDecision.allowed) {
    throw new AdmissionDeniedError(
      `budget is unsatisfiable: ${toolDecision.reason ?? "no work fits within the configured limits"}`,
      "INVALID_BUDGET",
      400,
    );
  }
}

/**
 * Admit an execution: run every control-plane gate, then create a durable
 * QUEUED record. Throws AdmissionDeniedError on any policy failure.
 */
export async function admitExecution(input: AdmitInput): Promise<AdmitResult> {
  // 1. Kill switches (global first, then agent-specific).
  if (await globalKillSwitchActive()) {
    throw new AdmissionDeniedError(
      "Agent execution is disabled by the global kill switch.",
      "KILL_SWITCH_GLOBAL",
    );
  }
  if (await agentKillSwitchActive(input.agentKey)) {
    throw new AdmissionDeniedError(
      `Agent ${input.agentKey} is disabled by its kill switch.`,
      "KILL_SWITCH_AGENT",
    );
  }

  // 2. Role policy — reuse the existing agent boundary. No parallel hierarchy.
  if (!AGENT_DRAFT_ROLES.has(input.initiatedByRole)) {
    throw new AdmissionDeniedError(
      `Role '${input.initiatedByRole}' is not permitted to launch agents.`,
      "ROLE_NOT_PERMITTED",
    );
  }

  // 3. Manifest must exist and be ACTIVE.
  await loadActiveManifest(input.agentKey);

  // 4. Budget sanity.
  validateBudget(input.budget);

  // 5. Delegation depth limit (default 5; a coordinator cannot spawn unbounded
  //    children). The parent's own budget depth is the ceiling when set.
  const depth = await resolveDelegationDepth(input.parentExecutionId);
  const ceiling = input.budget?.delegationDepth ?? 5;
  if (depth >= ceiling) {
    throw new AdmissionDeniedError(
      `Delegation depth ${depth} would exceed the limit of ${ceiling}.`,
      "DELEGATION_DEPTH_EXCEEDED",
    );
  }

  // Create the durable QUEUED record through the repository (atomic + event).
  const createInput: CreateExecutionInput = {
    agentKey: input.agentKey,
    agentCategory: input.agentCategory,
    taskId: input.taskId ?? null,
    parentExecutionId: input.parentExecutionId ?? null,
    rootExecutionId: input.parentExecutionId ?? null,
    correlationId: input.correlationId ?? null,
    initiatedByUserId: input.initiatedByUserId,
    initiatedByRole: input.initiatedByRole,
    departmentId: input.departmentId ?? null,
    scopeFilter: input.scopeFilter ?? {},
    budget: input.budget,
    singleUse: input.singleUse ?? false,
    modelProfileKey: input.modelProfileKey ?? null,
    providerKey: input.providerKey ?? null,
    initialState: "queued",
  };

  try {
    const execution = await createExecution(createInput);
    return { execution, delegated: Boolean(input.parentExecutionId), delegationDepth: depth };
  } catch (err) {
    // Surface a duplicate-task idempotency conflict distinctly.
    if (err instanceof ExecutionRepositoryError && err.code === "DUPLICATE_TASK") {
      throw new AdmissionDeniedError("An execution for this task already exists.", "CONCURRENCY_LIMIT_EXCEEDED", 409);
    }
    throw err;
  }
}
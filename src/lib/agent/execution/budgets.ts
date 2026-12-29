/**
 * agent-execution/budgets.ts — budget enforcement at execution + tool
 * boundaries (§9). Budgets are enforced HERE, in the control/execution layer —
 * never merely in the UI.
 *
 * A BudgetEnforcer reads the current consumption counters off an execution row
 * and answers, before each unit of work, whether another tool call / token /
 * millisecond of runtime is permitted. Exhaustion is a hard stop: the caller
 * (dispatcher, tool gateway) must not perform the work and must fail the
 * execution with BUDGET_EXHAUSTED.
 *
 * Pure and synchronous: it takes the row + limits and returns a decision, so
 * it is fully unit-testable without a DB.
 */

export interface BudgetCounters {
  tokensUsed: number;
  toolCallsUsed: number;
  /** Milliseconds elapsed since the execution started (0 when not started). */
  runtimeMs: number;
  /** Cost consumed so far (NUMERIC → number at the boundary). */
  costUsed?: number;
}

export interface BudgetLimits {
  tokens?: number | null;
  costNuc?: number | null;
  toolCalls?: number | null;
  runtimeMs?: number | null;
  /** Cost consumed so far (NUMERIC → number at the boundary). */
  costUsed?: number;
}

export type BudgetKind = "tokens" | "cost" | "tool_calls" | "runtime";

export interface BudgetDecision {
  allowed: boolean;
  /** Which limit was hit (only when allowed=false). */
  exhausted?: BudgetKind;
  /** The limit value that was hit. */
  limit?: number;
  /** Current consumption of the exhausted kind. */
  used?: number;
  /** Human-readable reason for the denial. */
  reason?: string;
}

/**
 * Decide whether ONE more tool call is permitted given current counters.
 * `increment` is the anticipated consumption of the upcoming call (default 1
 * tool call, 0 tokens — callers that know the token delta pass it explicitly).
 */
export function mayInvokeTool(
  limits: BudgetLimits,
  counters: BudgetCounters,
  increment: { tokens?: number; toolCalls?: number } = {},
): BudgetDecision {
  const toolCalls = limits.toolCalls ?? null;
  const tokens = limits.tokens ?? null;
  const runtimeMs = limits.runtimeMs ?? null;
  const cost = limits.costNuc ?? null;

  const incTool = increment.toolCalls ?? 1;
  const incTokens = increment.tokens ?? 0;

  // Tool-call ceiling.
  if (toolCalls != null && counters.toolCallsUsed + incTool > toolCalls) {
    return {
      allowed: false,
      exhausted: "tool_calls",
      limit: toolCalls,
      used: counters.toolCallsUsed,
      reason: `Tool-call budget exhausted: ${counters.toolCallsUsed}/${toolCalls} used.`,
    };
  }

  // Token ceiling.
  if (tokens != null && counters.tokensUsed + incTokens > tokens) {
    return {
      allowed: false,
      exhausted: "tokens",
      limit: tokens,
      used: counters.tokensUsed,
      reason: `Token budget exhausted: ${counters.tokensUsed}/${tokens} used.`,
    };
  }

  // Runtime ceiling.
  if (runtimeMs != null && counters.runtimeMs > runtimeMs) {
    return {
      allowed: false,
      exhausted: "runtime",
      limit: runtimeMs,
      used: counters.runtimeMs,
      reason: `Runtime budget exhausted: ${counters.runtimeMs}ms > ${runtimeMs}ms.`,
    };
  }

  // Cost ceiling.
  if (cost != null && (counters.costUsed ?? 0) > cost) {
    return {
      allowed: false,
      exhausted: "cost",
      limit: cost,
      used: counters.costUsed ?? 0,
      reason: `Cost budget exhausted: ${counters.costUsed ?? 0} > ${cost}.`,
    };
  }

  return { allowed: true };
}

/**
 * Decide whether a child execution may be delegated given the current depth.
 * Delegation depth is a hard ceiling — a coordinator cannot spawn unbounded
 * children (§7).
 */
export function mayDelegate(currentDepth: number, ceiling: number): BudgetDecision {
  if (currentDepth + 1 > ceiling) {
    return {
      allowed: false,
      exhausted: "tool_calls", // reuse the kind enum; depth is a structural limit
      limit: ceiling,
      used: currentDepth,
      reason: `Delegation depth ceiling reached: ${currentDepth}/${ceiling}.`,
    };
  }
  return { allowed: true };
}

/**
 * Compute the runtime elapsed for an execution from its started_at timestamp.
 * Returns 0 when the execution has not started. Exported so the dispatcher can
 * feed BudgetCounters.runtimeMs without re-deriving it.
 */
export function elapsedMs(startedAt: string | null, now: Date = new Date()): number {
  if (!startedAt) return 0;
  const start = new Date(startedAt).getTime();
  if (Number.isNaN(start)) return 0;
  return Math.max(0, now.getTime() - start);
}
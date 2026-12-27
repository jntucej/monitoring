/**
 * agent-execution/state-machine.ts — Agent execution lifecycle state machine.
 *
 * This is the authoritative definition of agent execution states and the only
 * allowed transitions between them. The control plane owns desired state; the
 * execution plane reports observed state. Desired and observed state are kept
 * distinct (see `desired_state` vs `observed_state` on the execution record).
 *
 * Design rules (§5 of the build directive):
 *   - Every transition is explicit and validated; invalid transitions throw.
 *   - Cancellation is idempotent (cancelling an already-cancelled execution is
 *     a no-op, not an error).
 *   - Terminal states (completed/failed/cancelled/expired) cannot be left.
 *   - The state machine is pure — no DB, no side effects — so it is fully
 *     unit-testable offline.
 */

/** Every state an agent execution can be in. */
export type ExecutionState =
  | "draft"
  | "disabled"
  | "enabled"
  | "queued"
  | "starting"
  | "running"
  | "waiting_approval"
  | "paused"
  | "cancelling"
  | "completed"
  | "failed"
  | "cancelled"
  | "timed_out"
  | "expired";

/** Terminal states — no transition out is allowed. */
export const TERMINAL_STATES: ReadonlySet<ExecutionState> = new Set<ExecutionState>([
  "completed",
  "failed",
  "cancelled",
  "timed_out",
  "expired",
]);

/** States from which an execution is actively doing work (or about to). */
export const ACTIVE_STATES: ReadonlySet<ExecutionState> = new Set<ExecutionState>([
  "queued",
  "starting",
  "running",
  "waiting_approval",
  "paused",
  "cancelling",
]);

/**
 * The allowed transition graph. Key = current state, value = set of states
 * reachable in one step. This is the single source of truth; the API and the
 * worker both validate through `assertTransition` / `canTransition`.
 */
export const ALLOWED_TRANSITIONS: Readonly<Record<ExecutionState, ReadonlySet<ExecutionState>>> = {
  draft: new Set<ExecutionState>(["enabled", "disabled"]),
  disabled: new Set<ExecutionState>(["enabled", "draft"]),
  enabled: new Set<ExecutionState>(["queued", "disabled"]),
  queued: new Set<ExecutionState>(["starting", "cancelling", "failed", "expired"]),
  starting: new Set<ExecutionState>(["running", "failed", "cancelling", "timed_out"]),
  running: new Set<ExecutionState>([
    "completed",
    "failed",
    "waiting_approval",
    "paused",
    "cancelling",
    "timed_out",
  ]),
  waiting_approval: new Set<ExecutionState>(["running", "paused", "cancelling", "failed", "expired"]),
  paused: new Set<ExecutionState>(["running", "cancelling", "failed", "expired"]),
  cancelling: new Set<ExecutionState>(["cancelled", "failed"]),
  completed: new Set<ExecutionState>(),
  failed: new Set<ExecutionState>(),
  cancelled: new Set<ExecutionState>(),
  timed_out: new Set<ExecutionState>(),
  expired: new Set<ExecutionState>(),
};

export class InvalidTransitionError extends Error {
  constructor(
    public readonly from: ExecutionState,
    public readonly to: ExecutionState,
  ) {
    super(`Invalid agent execution transition: ${from} → ${to}`);
    this.name = "InvalidTransitionError";
  }
}

/** True when `from → to` is a legal transition. */
export function canTransition(from: ExecutionState, to: ExecutionState): boolean {
  return ALLOWED_TRANSITIONS[from]?.has(to) ?? false;
}

/**
 * Assert that `from → to` is legal; throw `InvalidTransitionError` otherwise.
 * Idempotent cancellation: `cancelling → cancelled` and `cancelled → cancelled`
 * are both allowed (the latter via the idempotency helper below, not the graph).
 */
export function assertTransition(from: ExecutionState, to: ExecutionState): void {
  if (!canTransition(from, to)) {
    throw new InvalidTransitionError(from, to);
  }
}

/**
 * Idempotent cancellation check. Returns true when the caller may proceed to
 * `cancelled` — either because the transition is legal (from an active state)
 * or because the execution is already terminal-cancelled (no-op).
 */
export function canCancel(from: ExecutionState): boolean {
  if (from === "cancelled") return true; // idempotent no-op
  if (TERMINAL_STATES.has(from)) return false; // completed/failed/timed_out/expired: too late
  return true; // any active/draft/disabled state can be cancelled
}

/** True when the state is terminal (no further work possible). */
export function isTerminal(state: ExecutionState): boolean {
  return TERMINAL_STATES.has(state);
}

/** True when the state represents active (non-terminal) work. */
export function isActive(state: ExecutionState): boolean {
  return ACTIVE_STATES.has(state);
}

/** All states, for validation of input. */
export const ALL_STATES: readonly ExecutionState[] = [
  "draft",
  "disabled",
  "enabled",
  "queued",
  "starting",
  "running",
  "waiting_approval",
  "paused",
  "cancelling",
  "completed",
  "failed",
  "cancelled",
  "timed_out",
  "expired",
];

/** Type guard: is `value` a valid ExecutionState? */
export function isExecutionState(value: unknown): value is ExecutionState {
  return typeof value === "string" && (ALL_STATES as readonly string[]).includes(value);
}
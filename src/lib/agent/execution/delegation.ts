/**
 * agent-execution/delegation.ts — delegation authorisation + trust model (§7).
 *
 * A coordinator agent may delegate subtasks, but delegation is strictly
 * bounded and can NEVER escalate permissions:
 *
 *   - The child's allowed actions are the INTERSECTION of the parent's allowed
 *     actions and the child agent's manifest allowed_actions. A coordinator
 *     cannot grant a worker a tool the worker's own manifest does not permit.
 *   - Delegation depth is capped (the admission gate also enforces this).
 *   - The initiating user identity, original role, and original scope are
 *     PROPAGATED unchanged — a delegated child runs as the original initiator,
 *     never as a more privileged principal.
 *   - Loops are impossible because depth strictly increases and is capped.
 *
 * Pure functions only — fully unit-testable without a DB.
 */

export interface DelegationContext {
  /** The parent execution's allowed actions (outbox event types / tool names). */
  parentAllowedActions: string[];
  /** The child agent manifest's allowed actions. */
  childAllowedActions: string[];
  /** Current delegation depth (0 = top-level). */
  currentDepth: number;
  /** Maximum allowed delegation depth. */
  maxDepth: number;
  /** The initiating user's identity — propagated unchanged to the child. */
  initiatingUserId: string;
  /** The initiating user's role — propagated unchanged (never escalated). */
  initiatingRole: string;
  /** The initiating user's data scope — propagated unchanged. */
  scopeFilter: Record<string, unknown>;
}

export type DelegationDenialReason =
  | "DEPTH_EXCEEDED"
  | "NO_COMMON_ACTIONS"
  | "EMPTY_CHILD_ACTIONS";

export interface DelegationDecision {
  allowed: boolean;
  reason?: DelegationDenialReason;
  /** The child's effective allowed actions (intersection) when allowed. */
  effectiveAllowedActions?: string[];
  /** Depth the child will occupy when allowed. */
  childDepth?: number;
}

/**
 * Decide whether a delegation is permitted and compute the child's effective
 * allowed actions. The child can only ever do a SUBSET of what the parent can
 * do, intersected with its own manifest permissions — never a superset.
 */
export function authoriseDelegation(ctx: DelegationContext): DelegationDecision {
  const childDepth = ctx.currentDepth + 1;

  // 1. Depth ceiling — prevents infinite delegation loops and unbounded fan-out.
  if (childDepth > ctx.maxDepth) {
    return {
      allowed: false,
      reason: "DEPTH_EXCEEDED",
      childDepth,
    };
  }

  // 2. The child must have its own declared actions.
  if (ctx.childAllowedActions.length === 0) {
    return { allowed: false, reason: "EMPTY_CHILD_ACTIONS", childDepth };
  }

  // 3. Effective actions = intersection(parent, child). A coordinator cannot
  //    grant a worker a capability the worker's manifest does not allow, and a
  //    worker cannot exceed the parent's authority.
  const parentSet = new Set(ctx.parentAllowedActions);
  const effective = ctx.childAllowedActions.filter((a) => parentSet.has(a));
  if (effective.length === 0) {
    return { allowed: false, reason: "NO_COMMON_ACTIONS", childDepth };
  }

  return { allowed: true, effectiveAllowedActions: effective, childDepth };
}

/**
 * Compute the scope a delegated child must run under. The child inherits the
 * initiating user's scope UNCHANGED — delegation never widens data scope. This
 * is the anti-escalation guarantee at the data layer.
 */
export function propagateScope(ctx: DelegationContext): Record<string, unknown> {
  // Shallow copy so the child cannot mutate the parent's scope object, but the
  // CONTENT is identical — no widening, no narrowing beyond the parent.
  return { ...ctx.scopeFilter };
}

/**
 * Verify a proposed child identity does not escalate the initiating principal.
 * Returns true only when the child runs as the original initiator with the
 * original role. Any change to the principal is a privilege-escalation attempt.
 */
export function identityDoesNotEscalate(
  initiating: { userId: string; role: string },
  child: { userId: string; role: string },
): boolean {
  return child.userId === initiating.userId && child.role === initiating.role;
}
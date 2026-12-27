/**
 * tests/unit/agent-execution-delegation.test.ts — delegation trust model (§7).
 *
 * Locks the anti-escalation guarantees:
 *   - a child can only do the INTERSECTION of parent + own manifest actions,
 *   - depth is capped (no infinite loops / unbounded fan-out),
 *   - scope is propagated unchanged (never widened),
 *   - identity/role never escalate through delegation,
 *   - an empty child action set is rejected.
 */
import { describe, it, expect } from "vitest";
import {
  authoriseDelegation,
  propagateScope,
  identityDoesNotEscalate,
  type DelegationContext,
} from "@/lib/agent/execution/delegation";

const baseCtx = (over: Partial<DelegationContext> = {}): DelegationContext => ({
  parentAllowedActions: ["draft_circular", "route_approval", "send_notification"],
  childAllowedActions: ["draft_circular", "send_notification"],
  currentDepth: 0,
  maxDepth: 5,
  initiatingUserId: "user-1",
  initiatingRole: "faculty",
  scopeFilter: { department: "cse" },
  ...over,
});

describe("authoriseDelegation — action intersection (no escalation)", () => {
  it("grants only the intersection of parent and child actions", () => {
    const d = authoriseDelegation(baseCtx());
    expect(d.allowed).toBe(true);
    // draft_circular + send_notification are common; route_approval is parent-only.
    expect(d.effectiveAllowedActions).toEqual(["draft_circular", "send_notification"]);
    expect(d.effectiveAllowedActions).not.toContain("route_approval");
  });

  it("never grants a child action the parent lacks", () => {
    const d = authoriseDelegation(
      baseCtx({
        parentAllowedActions: ["draft_circular"],
        childAllowedActions: ["draft_circular", "delete_everything"],
      }),
    );
    expect(d.allowed).toBe(true);
    expect(d.effectiveAllowedActions).toEqual(["draft_circular"]);
    expect(d.effectiveAllowedActions).not.toContain("delete_everything");
  });

  it("denies when parent and child share no actions", () => {
    const d = authoriseDelegation(
      baseCtx({
        parentAllowedActions: ["draft_circular"],
        childAllowedActions: ["send_sms"],
      }),
    );
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("NO_COMMON_ACTIONS");
  });

  it("denies a child with an empty action set", () => {
    const d = authoriseDelegation(baseCtx({ childAllowedActions: [] }));
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("EMPTY_CHILD_ACTIONS");
  });
});

describe("authoriseDelegation — depth ceiling", () => {
  it("allows delegation under the ceiling", () => {
    const d = authoriseDelegation(baseCtx({ currentDepth: 2, maxDepth: 5 }));
    expect(d.allowed).toBe(true);
    expect(d.childDepth).toBe(3);
  });

  it("denies delegation that would exceed the ceiling", () => {
    const d = authoriseDelegation(baseCtx({ currentDepth: 5, maxDepth: 5 }));
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("DEPTH_EXCEEDED");
  });

  it("denies at depth 0 with ceiling 0", () => {
    const d = authoriseDelegation(baseCtx({ currentDepth: 0, maxDepth: 0 }));
    expect(d.allowed).toBe(false);
    expect(d.reason).toBe("DEPTH_EXCEEDED");
  });

  it("depth strictly increases so loops cannot form", () => {
    let depth = 0;
    let guard = 0;
    while (guard < 100) {
      const d = authoriseDelegation(baseCtx({ currentDepth: depth, maxDepth: 5 }));
      if (!d.allowed) break;
      depth = d.childDepth as number;
      guard += 1;
    }
    // With maxDepth 5, exactly 5 delegations are possible then it stops.
    expect(depth).toBe(5);
    expect(guard).toBe(5);
  });
});

describe("propagateScope — data scope never widens", () => {
  it("propagates the initiating scope unchanged", () => {
    const scope = propagateScope(baseCtx({ scopeFilter: { department: "cse", year: 2 } }));
    expect(scope).toEqual({ department: "cse", year: 2 });
  });

  it("returns a copy so the child cannot mutate the parent scope", () => {
    const ctx = baseCtx({ scopeFilter: { department: "cse" } });
    const scope = propagateScope(ctx);
    scope.department = "admin";
    expect(ctx.scopeFilter.department).toBe("cse");
  });
});

describe("identityDoesNotEscalate", () => {
  it("accepts a child running as the original initiator", () => {
    expect(
      identityDoesNotEscalate(
        { userId: "user-1", role: "faculty" },
        { userId: "user-1", role: "faculty" },
      ),
    ).toBe(true);
  });

  it("rejects a child that changes the principal", () => {
    expect(
      identityDoesNotEscalate(
        { userId: "user-1", role: "faculty" },
        { userId: "user-2", role: "faculty" },
      ),
    ).toBe(false);
  });

  it("rejects a child that escalates the role", () => {
    expect(
      identityDoesNotEscalate(
        { userId: "user-1", role: "faculty" },
        { userId: "user-1", role: "sysadmin" },
      ),
    ).toBe(false);
  });
});
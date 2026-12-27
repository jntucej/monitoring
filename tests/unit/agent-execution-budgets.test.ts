/**
 * tests/unit/agent-execution-budgets.test.ts — budget enforcement (§9).
 *
 * Locks the contract: budgets are enforced at the execution/tool boundary,
 * not merely in the UI. Exhaustion is a hard stop with an accurate reason.
 */
import { describe, it, expect } from "vitest";
import {
  mayInvokeTool,
  mayDelegate,
  elapsedMs,
  type BudgetCounters,
  type BudgetLimits,
} from "@/lib/agent/execution/budgets";

const counters = (over: Partial<BudgetCounters> = {}): BudgetCounters => ({
  tokensUsed: 0,
  toolCallsUsed: 0,
  runtimeMs: 0,
  ...over,
});

describe("mayInvokeTool — tool-call ceiling", () => {
  it("allows a call under the ceiling", () => {
    const d = mayInvokeTool({ toolCalls: 5 }, counters({ toolCallsUsed: 2 }));
    expect(d.allowed).toBe(true);
  });

  it("denies when the call would exceed the ceiling", () => {
    const d = mayInvokeTool({ toolCalls: 3 }, counters({ toolCallsUsed: 3 }));
    expect(d.allowed).toBe(false);
    expect(d.exhausted).toBe("tool_calls");
    expect(d.limit).toBe(3);
    expect(d.used).toBe(3);
  });

  it("denies when the increment alone exceeds the ceiling", () => {
    const d = mayInvokeTool({ toolCalls: 2 }, counters({ toolCallsUsed: 1 }), { toolCalls: 5 });
    expect(d.allowed).toBe(false);
    expect(d.exhausted).toBe("tool_calls");
  });

  it("allows exactly at the ceiling (used == limit-1, +1 == limit)", () => {
    const d = mayInvokeTool({ toolCalls: 3 }, counters({ toolCallsUsed: 2 }));
    expect(d.allowed).toBe(true);
  });
});

describe("mayInvokeTool — token ceiling", () => {
  it("denies when tokens would exceed the ceiling", () => {
    const d = mayInvokeTool({ tokens: 100 }, counters({ tokensUsed: 90 }), { tokens: 20 });
    expect(d.allowed).toBe(false);
    expect(d.exhausted).toBe("tokens");
    expect(d.limit).toBe(100);
  });

  it("allows when tokens fit exactly", () => {
    const d = mayInvokeTool({ tokens: 100 }, counters({ tokensUsed: 80 }), { tokens: 20 });
    expect(d.allowed).toBe(true);
  });

  it("ignores the token ceiling when no token budget is set", () => {
    const d = mayInvokeTool({}, counters({ tokensUsed: 999_999 }), { tokens: 1000 });
    expect(d.allowed).toBe(true);
  });
});

describe("mayInvokeTool — runtime + cost ceilings", () => {
  it("denies when runtime exceeds the ceiling", () => {
    const d = mayInvokeTool({ runtimeMs: 1000 }, counters({ runtimeMs: 1500 }));
    expect(d.allowed).toBe(false);
    expect(d.exhausted).toBe("runtime");
  });

  it("denies when cost exceeds the ceiling", () => {
    const d = mayInvokeTool({ costNuc: 10 }, { ...counters(), costUsed: 12 });
    expect(d.allowed).toBe(false);
    expect(d.exhausted).toBe("cost");
  });
});

describe("mayInvokeTool — no budget set", () => {
  it("allows everything when no limits are configured", () => {
    const d = mayInvokeTool({}, counters({ tokensUsed: 1e9, toolCallsUsed: 1e9, runtimeMs: 1e9 }));
    expect(d.allowed).toBe(true);
  });
});

describe("mayDelegate — depth ceiling", () => {
  it("allows delegation under the ceiling", () => {
    expect(mayDelegate(2, 5).allowed).toBe(true);
  });

  it("denies delegation that would exceed the ceiling", () => {
    const d = mayDelegate(5, 5);
    expect(d.allowed).toBe(false);
    expect(d.limit).toBe(5);
    expect(d.used).toBe(5);
  });

  it("denies delegation at depth 0 with ceiling 0", () => {
    expect(mayDelegate(0, 0).allowed).toBe(false);
  });
});

describe("elapsedMs", () => {
  it("returns 0 when the execution has not started", () => {
    expect(elapsedMs(null)).toBe(0);
  });

  it("returns elapsed milliseconds since start", () => {
    const start = new Date("2026-12-27T00:00:00Z");
    const now = new Date("2026-12-27T00:00:05Z");
    expect(elapsedMs(start.toISOString(), now)).toBe(5000);
  });

  it("never returns a negative elapsed time", () => {
    const start = new Date("2026-12-27T00:00:05Z");
    const now = new Date("2026-12-27T00:00:00Z");
    expect(elapsedMs(start.toISOString(), now)).toBe(0);
  });

  it("returns 0 for an invalid timestamp", () => {
    expect(elapsedMs("not-a-date")).toBe(0);
  });
});
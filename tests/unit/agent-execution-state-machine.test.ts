/**
 * tests/unit/agent-execution-state-machine.test.ts — Agent execution lifecycle
 * state machine (§5 of the build directive).
 *
 * Locks the contract:
 *   - invalid transitions are rejected,
 *   - cancellation is idempotent,
 *   - terminal states cannot be left,
 *   - active/terminal classification is correct,
 *   - the transition graph matches the documented lifecycle.
 */
import { describe, it, expect } from "vitest";
import {
  canTransition,
  assertTransition,
  canCancel,
  isTerminal,
  isActive,
  isExecutionState,
  InvalidTransitionError,
  TERMINAL_STATES,
  ALL_STATES,
  type ExecutionState,
} from "@/lib/agent/execution/state-machine";

describe("agent execution state machine — transition validation", () => {
  it("allows the happy path draft → enabled → queued → starting → running → completed", () => {
    const path: ExecutionState[] = ["draft", "enabled", "queued", "starting", "running", "completed"];
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(path[i], path[i + 1]), `${path[i]} → ${path[i + 1]}`).toBe(true);
      expect(() => assertTransition(path[i], path[i + 1])).not.toThrow();
    }
  });

  it("rejects skipping states (draft → running is not allowed)", () => {
    expect(canTransition("draft", "running")).toBe(false);
    expect(() => assertTransition("draft", "running")).toThrow(InvalidTransitionError);
  });

  it("rejects backward transitions out of terminal states", () => {
    for (const terminal of ["completed", "failed", "cancelled", "timed_out", "expired"] as const) {
      expect(canTransition(terminal, "running"), `${terminal} → running`).toBe(false);
      expect(canTransition(terminal, "queued"), `${terminal} → queued`).toBe(false);
      expect(() => assertTransition(terminal, "running")).toThrow(InvalidTransitionError);
    }
  });

  it("allows running → waiting_approval and back (human-in-the-loop)", () => {
    expect(canTransition("running", "waiting_approval")).toBe(true);
    expect(canTransition("waiting_approval", "running")).toBe(true);
    expect(canTransition("waiting_approval", "paused")).toBe(true);
    expect(canTransition("paused", "running")).toBe(true);
  });

  it("routes cancellation through cancelling → cancelled", () => {
    expect(canTransition("running", "cancelling")).toBe(true);
    expect(canTransition("cancelling", "cancelled")).toBe(true);
    // But not directly running → cancelled.
    expect(canTransition("running", "cancelled")).toBe(false);
  });

  it("throws a typed error with from/to on invalid transition", () => {
    try {
      assertTransition("completed", "running");
      expect.unreachable("should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.from).toBe("completed");
      expect(e.to).toBe("running");
    }
  });
});

describe("agent execution state machine — idempotent cancellation", () => {
  it("canCancel is true for every active state", () => {
    for (const s of ["queued", "starting", "running", "waiting_approval", "paused", "cancelling"] as const) {
      expect(canCancel(s), `canCancel(${s})`).toBe(true);
    }
  });

  it("canCancel is a true no-op for an already-cancelled execution", () => {
    expect(canCancel("cancelled")).toBe(true);
  });

  it("canCancel is false for other terminal states (too late to cancel)", () => {
    expect(canCancel("completed")).toBe(false);
    expect(canCancel("failed")).toBe(false);
    expect(canCancel("timed_out")).toBe(false);
    expect(canCancel("expired")).toBe(false);
  });
});

describe("agent execution state machine — classification", () => {
  it("classifies terminal states correctly", () => {
    for (const s of TERMINAL_STATES) {
      expect(isTerminal(s)).toBe(true);
    }
    expect(isTerminal("running")).toBe(false);
    expect(isTerminal("queued")).toBe(false);
  });

  it("classifies active states correctly", () => {
    for (const s of ["queued", "starting", "running", "waiting_approval", "paused", "cancelling"] as const) {
      expect(isActive(s), `isActive(${s})`).toBe(true);
    }
    expect(isActive("completed")).toBe(false);
    expect(isActive("draft")).toBe(false);
  });

  it("isExecutionState guards unknown values", () => {
    expect(isExecutionState("running")).toBe(true);
    expect(isExecutionState("draft")).toBe(true);
    expect(isExecutionState("nonsense")).toBe(false);
    expect(isExecutionState(42)).toBe(false);
    expect(isExecutionState(null)).toBe(false);
  });

  it("ALL_STATES contains every documented lifecycle state", () => {
    const expected: ExecutionState[] = [
      "draft", "disabled", "enabled", "queued", "starting", "running",
      "waiting_approval", "paused", "cancelling", "completed", "failed",
      "cancelled", "timed_out", "expired",
    ];
    expect([...ALL_STATES].sort()).toEqual([...expected].sort());
  });
});
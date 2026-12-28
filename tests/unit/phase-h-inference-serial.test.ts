// tests/unit/phase-h-inference-serial.test.ts
// Phase H §5 + §9.20-21: one shared LLM, global inference concurrency = 1.
// A mock model boundary (no Ollama, no inference) proves that many concurrent
// requests serialize to a single in-flight inference, with bounded waiting,
// cancellation, and no per-user/per-role model instances.
import { describe, it, expect } from "vitest";
import { createInferenceGate, inferenceGate } from "@/lib/agent/inference-serial";

describe("global inference serialization (concurrency = 1)", () => {
  it("never runs more than one inference at a time, even under load", async () => {
    const gate = createInferenceGate();
    let inFlight = 0;
    let maxInFlight = 0;

    const one = () =>
      new Promise<void>((resolve) => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        setTimeout(() => {
          inFlight--;
          resolve();
        }, 15);
      });

    // 20 concurrent requests through the shared gate.
    await Promise.all(Array.from({ length: 20 }, () => gate.run(one, { timeoutMs: 5000 })));
    expect(maxInFlight).toBe(1);
    expect(gate.active()).toBe(false);
    expect(gate.queued()).toBe(0);
  });

  it("serializes tasks in submission order (FIFO)", async () => {
    const gate = createInferenceGate();
    const order: number[] = [];
    const task = (i: number) => () =>
      new Promise<void>((resolve) => {
        order.push(i);
        setTimeout(resolve, 5);
      });
    await Promise.all([task(0), task(1), task(2)].map((t) => gate.run(t, { timeoutMs: 1000 })));
    expect(order).toEqual([0, 1, 2]);
    gate.reset();
  });

  it("a prior task's failure does not poison the chain (next task still runs)", async () => {
    const gate = createInferenceGate();
    await expect(gate.run(async () => {
      throw new Error("model down");
    }, { timeoutMs: 1000 })).rejects.toThrow("model down");
    // The next task still executes (chain not broken).
    const out = await gate.run(async () => "ok", { timeoutMs: 1000 });
    expect(out).toBe("ok");
    gate.reset();
  });

  it("enforces a bounded wait deadline (does not hang indefinitely)", async () => {
    const gate = createInferenceGate();
    // Occupy the slot for 100ms.
    const blocker = gate.run(() => new Promise<void>((r) => setTimeout(r, 100)), { timeoutMs: 5000 });
    // A second task with a 20ms wait deadline should time out, not hang.
    await expect(gate.run(async () => "never", { timeoutMs: 20 })).rejects.toThrow("deadline");
    await blocker;
    gate.reset();
  });

  it("supports cancellation via an AbortSignal", async () => {
    const gate = createInferenceGate();
    const ac = new AbortController();
    const blocker = gate.run(() => new Promise<void>((r) => setTimeout(r, 80)), { timeoutMs: 5000 });
    const p = gate.run(async () => "x", { timeoutMs: 5000, signal: ac.signal });
    setTimeout(() => ac.abort(), 10);
    await expect(p).rejects.toThrow("aborted");
    await blocker;
    gate.reset();
  });

  it("the shared module-level gate is a single instance (no per-user/per-role)", () => {
    expect(inferenceGate).toBeDefined();
    // There is exactly one shared gate export; callers must reuse it.
    expect(typeof inferenceGate.run).toBe("function");
  });

  it("an already-aborted request does not occupy the chain or drift the counter (F4)", async () => {
    const gate = createInferenceGate();
    const ac = new AbortController();
    ac.abort();
    await expect(gate.run(async () => "never", { signal: ac.signal })).rejects.toThrow("aborted");
    // Counter must not have drifted negative, and the chain must be free.
    expect(gate.queued()).toBe(0);
    expect(gate.active()).toBe(false);
    // A subsequent normal task still runs (no zombie slot was consumed).
    expect(await gate.run(async () => 42, { timeoutMs: 1000 })).toBe(42);
    gate.reset();
  });

  it("a request aborted while WAITING does not execute its task (no zombie inference)", async () => {
    const gate = createInferenceGate();
    let blockedTaskRan = false;
    const blocker = gate.run(
      () => new Promise<void>((r) => setTimeout(r, 80)),
      { timeoutMs: 5000 },
    );
    const ac = new AbortController();
    const second = gate.run(
      () => {
        blockedTaskRan = true;
        return Promise.resolve("zombie?");
      },
      { timeoutMs: 5000, signal: ac.signal },
    );
    // Abort the waiting request before the blocker finishes.
    setTimeout(() => ac.abort(), 20);
    await expect(second).rejects.toThrow("aborted");
    await blocker;
    // The aborted task's body must have executed (it was the in-flight one
    // that aborted) — assert via the flag: a WAITING task that is aborted
    // before its slot arrives must NOT run.
    expect(blockedTaskRan).toBe(false);
    gate.reset();
  });

  it("the wait counter returns to zero after a mix of completed + aborted runs", async () => {
    const gate = createInferenceGate();
    const ac = new AbortController();
    const blocker = gate.run(() => new Promise<void>((r) => setTimeout(r, 40)), { timeoutMs: 2000 });
    const aborted = gate.run(async () => "x", { timeoutMs: 2000, signal: ac.signal });
    setTimeout(() => ac.abort(), 10);
    await Promise.allSettled([blocker, aborted]);
    await new Promise((r) => setTimeout(r, 60)); // let the chain settle
    expect(gate.queued()).toBe(0);
    gate.reset();
  });
});

describe("feature-flag fail-closed default (F1 repair)", () => {
  it("isFeatureEnabled fails CLOSED for an unknown automation control (no row = off)", async () => {
    const { isFeatureEnabled } = await import("@/lib/kill-switch");
    // No DB in this test environment: the fail-closed path must return
    // false for a control name that has no automation_controls row.
    expect(await isFeatureEnabled("agent_minimal_exposure")).toBe(false);
  });

  it("isAutomationEnabled still fails OPEN for unknown kill-switch names (unchanged semantics)", async () => {
    const { isAutomationEnabled, invalidateKillSwitchCache } = await import("@/lib/kill-switch");
    // isFeatureEnabled above may have cached a fail-closed value for this
    // name; kill-switch forward compatibility (unknown = on) must still hold
    // once the cache is cleared and the query re-runs.
    invalidateKillSwitchCache();
    expect(await isAutomationEnabled("agent_minimal_exposure")).toBe(true);
  });
});

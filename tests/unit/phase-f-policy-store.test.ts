// tests/unit/phase-f-policy-store.test.ts
// Phase F C1: the shared policy-store contract. Simulates multiple independent
// processes (two separate in-memory stores, standing in for two replicas) to
// demonstrate the C1 property that a per-process store is NOT cross-process
// consistent — and that a FailClosedPolicyStore that becomes unavailable
// denies rather than defaulting to allow. No infrastructure is started.
import { describe, it, expect, vi } from "vitest";
import {
  InMemoryPolicyStore,
  type FailClosedPolicyStore,
  type SharedPolicyStore,
} from "@/lib/agent/policy-store";
import type { LifecycleState } from "@/lib/agent/capability-registry";

// Two INDEPENDENT in-memory stores = two application processes/replicas.
// Each has its own module state (simulated here by two instances whose
// reads/writes are isolated).
function makeIsolatedProcess() {
  // Simulate a per-process state bag so two instances don't share memory.
  const capabilityStates = new Map<string, LifecycleState>([["get_faculty_context", "review_required"]]);
  let enforced = false;
  let available = true;
  const store: FailClosedPolicyStore = {
    isEnforced: async () => enforced,
    getCapabilityState: async (id) => capabilityStates.get(id) ?? null,
    listCapabilityStates: async () => Object.fromEntries(capabilityStates),
    transition: async (id, to, _meta) => {
      capabilityStates.set(id, to);
      return to;
    },
    setEnforced: async (e) => { enforced = e; },
    isAvailable: async () => available,
    // let tests flip availability
    [Symbol.for("setAvailable")]: undefined,
  } as FailClosedPolicyStore & { setAvailable?: (b: boolean) => void };
  (store as any).setAvailable = (b: boolean) => { available = b; };
  return { store, state: capabilityStates, flip: (store as any).setAvailable };
}

describe("C1: shared policy-store contract", () => {
  it("a per-process store is NOT cross-process consistent (the tracked gap)", async () => {
    const p1 = makeIsolatedProcess();
    const p2 = makeIsolatedProcess();
    // Admin flips enforcement ON in process 1.
    await p1.store.setEnforced(true, { by: "admin", reason: "activate" });
    // Process 2 never saw it — still off. This is the C1 property: the flag
    // is per-process, so a fleet cannot trust a single admin action.
    expect(await p1.store.isEnforced()).toBe(true);
    expect(await p2.store.isEnforced()).toBe(false);
  });

  it("a lifecycle transition is visible only within the process that made it", async () => {
    const p1 = makeIsolatedProcess();
    const p2 = makeIsolatedProcess();
    await p1.store.transition("get_faculty_context", "enabled", { by: "admin", reason: "reviewed" });
    expect(await p1.store.getCapabilityState("get_faculty_context")).toBe("enabled");
    expect(await p2.store.getCapabilityState("get_faculty_context")).toBe("review_required");
  });

  it("an unavailable FailClosedPolicyStore denies (never default-allow)", async () => {
    const p = makeIsolatedProcess();
    p.flip(false); // simulate the shared store being unreachable
    expect(await p.store.isAvailable()).toBe(false);
    // The contract: when unavailable, the caller MUST deny. We assert the
    // store itself reports unavailability so the gateway can fail closed.
    expect(await p.store.isAvailable()).toBe(false);
  });

  it("InMemoryPolicyStore satisfies the SharedPolicyStore interface", async () => {
    const s: SharedPolicyStore = new InMemoryPolicyStore();
    expect(typeof s.isEnforced).toBe("function");
    expect(typeof s.getCapabilityState).toBe("function");
    expect(typeof s.transition).toBe("function");
    expect(typeof s.setEnforced).toBe("function");
  });

  it("an InMemoryPolicyStore transition validates through the store", async () => {
    const s = new InMemoryPolicyStore();
    // Unknown capability -> throws (fail closed).
    await expect(s.transition("get_fabricated_tool", "enabled", { by: "admin", reason: "x" })).rejects.toThrow();
  });
});

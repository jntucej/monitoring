// src/lib/agent/policy-store.ts
// Phase F C1 (tracked infrastructure-integration requirement): the SHARED
// POLICY-STORE CONTRACT.
//
// The governance state (enforcement flag + per-capability lifecycle state +
// individual restrictions/exceptions) must be consistent ACROSS PROCESSES for
// fleet-wide enforcement to be trustworthy. Today it lives in a per-process
// module singleton (governance-config.ts), which is safe within one process
// (fails safe: defaults OFF) but CANNOT provide consistent multi-process
// governance.
//
// This module defines the interface a shared store (Postgres table, config
// service, etc.) must implement, and makes the current in-memory
// implementation pluggable behind it. The contract guarantees:
//   - reads return the authoritative state, or fail closed (unavailable),
//   - writes are durable and visible to every process that reads,
//   - a missing/unavailable store NEVER yields a default-allow.
//
// IMPLEMENTATION STATUS: the in-memory store is the only implementation and
// is the correct default for the architecture/implementation phase. The
// shared-storage integration (DB-backed store, cross-replica consistency,
// short-TTL read cache) is a named follow-up that lands when the deployment
// infrastructure is ready. It is NOT started here.
//
// "Architecture complete" (this interface + pluggable store + fail-closed
// semantics) is distinct from "infrastructure integrated" (a shared store
// actually deployed) — do not conflate the two.

import type { LifecycleState } from "./capability-registry";

/** A durable, cross-process shared policy store. */
export interface SharedPolicyStore {
  /** Is gateway-level governance enforcement active fleet-wide? */
  isEnforced(): Promise<boolean>;
  /** Lifecycle state of one capability. null = unknown capability. */
  getCapabilityState(capabilityId: string): Promise<LifecycleState | null>;
  /** All capability states (for the admin view + gateway enforcement). */
  listCapabilityStates(): Promise<Record<string, LifecycleState>>;
  /**
   * Transition one capability. Returns the new state, or throws on an invalid
   * transition / unknown capability / unavailable store.
   */
  transition(capabilityId: string, to: LifecycleState, meta: { by: string; reason: string }): Promise<LifecycleState>;
  /** Set the fleet-wide enforcement flag. */
  setEnforced(enforced: boolean, meta: { by: string; reason: string }): Promise<void>;
}

/**
 * A store whose reads fail closed: any unavailable state is treated as
 * "enforcement unknown -> deny", never as "allow". This is the contract the
 * shared store MUST satisfy at the gateway boundary.
 */
export interface FailClosedPolicyStore extends SharedPolicyStore {
  /** Whether the store itself is reachable. When false, callers must deny. */
  isAvailable(): Promise<boolean>;
}

// ── In-memory reference implementation (current default; single-process) ────
//
// Backed by the module-level state in governance-config. It satisfies the
// interface within one process. It is NOT cross-process consistent — that is
// exactly the gap C1 tracks for the shared-storage integration.

import {
  getGovernanceConfig,
  setEnforced,
  transitionCapabilityState,
} from "./governance-config";
import { LIFECYCLE_STATES, type LifecycleState as LS } from "./capability-registry";

export class InMemoryPolicyStore implements FailClosedPolicyStore {
  async isEnforced(): Promise<boolean> {
    return getGovernanceConfig().enforced;
  }
  async getCapabilityState(id: string): Promise<LS | null> {
    return getGovernanceConfig().capabilityStates.get(id) ?? null;
  }
  async listCapabilityStates(): Promise<Record<string, LS>> {
    const out: Record<string, LS> = {};
    for (const [k, v] of getGovernanceConfig().capabilityStates) out[k] = v;
    return out;
  }
  async transition(id: string, to: LS, meta: { by: string; reason: string }): Promise<LS> {
    const result = transitionCapabilityState(id, to, meta);
    if (!result.ok) throw new Error(result.error ?? "transition failed");
    return to;
  }
  async setEnforced(enforced: boolean, meta: { by: string; reason: string }): Promise<void> {
    setEnforced(enforced, meta);
  }
  // In-memory is always available within its process.
  async isAvailable(): Promise<boolean> {
    return true;
  }
}

/**
 * The pluggable store used by the gateway. Defaults to the in-memory
 * implementation. A deployment integrates a shared store by calling
 * setPolicyStore() with a FailClosedPolicyStore backed by shared storage.
 * The gateway then consults THIS store, so the current implementation stays
 * fully replaceable without touching execution logic.
 */
let activeStore: FailClosedPolicyStore = new InMemoryPolicyStore();

export function setPolicyStore(store: FailClosedPolicyStore): void {
  activeStore = store;
}
export function getPolicyStore(): FailClosedPolicyStore {
  return activeStore;
}

// Keep the lifecycle state list reachable for store implementers.
export { LIFECYCLE_STATES };

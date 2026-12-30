// src/lib/agent/governance-config.ts
// Phase F §4 (Level 1-3): governance ENFORCEMENT CONFIGURATION.
//
// The governance layer is ACTIVITY-GATED so that the transition from "Phase E
// behavior" to "fully governed" is a controlled, audited admin decision rather
// than a silent default:
//
//   - enforced=false (DEFAULT, pre-review): the gateway preserves Phase E
//     behavior (role gate + scope). No capability is auto-enabled; the
//     registry still records review_required for everything.
//   - enforced=true (post-review, admin-activated): the gateway only executes
//     capabilities explicitly in `enabledCapabilities` (governance state
//     `enabled`). Anything else — review_required, approved-but-not-enabled,
//     disabled, rejected, deprecated, unknown — is denied.
//
// This module holds the in-memory config. Production wiring (reading the
// enabled set from the governance store, admin activation) updates it; tests
// inject values directly. There are NO resident processes here.

import type { IndividualPolicySource } from "./individual-policy";
import {
  assertValidTransition,
  LIFECYCLE_STATES,
  type CapabilityRecord,
  type LifecycleState,
  buildCapabilityRecords,
} from "./capability-registry";
import { AGENT_TOOL_IDENTITIES } from "./tool-identities";

export type { LifecycleState };

export interface GovernanceConfig {
  /** Level 1-3: is gateway-level capability governance enforcement ON? */
  enforced: boolean;
  /** The set of capability IDs whose governance state is `enabled`. */
  enabledCapabilities: Set<string>;
  /** Optional individual-policy source for execution-time individual checks. */
  individualSource: IndividualPolicySource | null;
  /** Who/when/why enforced was last changed (audit). */
  lastChangedBy?: string;
  lastChangedAt?: string;
  lastChangeReason?: string;
  /**
   * Per-capability lifecycle state (default: review_required for every known
   * identity). This is the governance store the admin API mutates through
   * validated transitions only. Persistence (DB-backed store) is a named
   * follow-up; until then the store is in-process, which is safe because
   * enforcement is OFF by default (nothing is auto-enabled).
   */
  capabilityStates: Map<string, LifecycleState>;
}

function defaultCapabilityStates(): Map<string, LifecycleState> {
  // Every known capability starts at review_required — never auto-enabled.
  return new Map(
    buildCapabilityRecords(AGENT_TOOL_IDENTITIES as string[]).map((r) => [r.id, r.state]),
  );
}

const DEFAULT_CONFIG: GovernanceConfig = {
  enforced: false,
  enabledCapabilities: new Set<string>(),
  individualSource: null,
  capabilityStates: defaultCapabilityStates(),
};

let config: GovernanceConfig = {
  ...DEFAULT_CONFIG,
  enabledCapabilities: new Set<string>(),
  capabilityStates: defaultCapabilityStates(),
};

/**
 * Boot-time read-only capability set — the reviewed, role-gated family of
 * READ tools (deterministic-workflow building blocks). Enabled ONLY when
 * GATE_AGENT_READ_CAPS=1 (operator opt-in; off by default = no change to
 * current behavior). These are read-only operations already role-gated by
 * the permission engine (FACULTY_READ_TOOLS, HOD_READ_TOOLS, etc.); the
 * gateway revalidates role + individual policy + resource scope at
 * execution time regardless of this discovery enablement.
 */
const READ_CAPABILITIES: readonly string[] = [
  // family context + dashboard (role-scoped reads, no writes)
  "get_faculty_context",
  "get_faculty_dashboard",
  "get_faculty_assignments",
  "get_faculty_timetable",
  "get_faculty_roster",
  "get_faculty_attendance",
  "get_faculty_marks",
  "get_faculty_mentees",
  "get_hod_context",
  "get_hod_dashboard",
  "get_hod_approvals",
  "get_hod_academic_status",
  "get_hod_attendance_corrections",
  "get_hod_exam_reviews",
  "get_hod_oie_bridge",
  "get_hod_responsibilities",
];

if (process.env.GATE_AGENT_READ_CAPS === "1") {
  const states = new Map(getGovernanceConfig().capabilityStates);
  for (const id of READ_CAPABILITIES) {
    // Only transition KNOWN capabilities; unknown ids stay fail-closed.
    if (states.has(id)) states.set(id, "enabled");
  }
  config = { ...config, capabilityStates: states };
}

/**
 * Explicit opt-in via env var (GATE_AGENT_READ_CAPS_ENABLE="id1,id2,...").
 * Operator-controlled, auditable, and takes effect at boot (no restart
 * required for in-memory state — set the env and restart the service).
 */
const ENABLED_CAPS = process.env.GATE_AGENT_READ_CAPS_ENABLE?.split(",").map((s) => s.trim()).filter(Boolean);
if (ENABLED_CAPS?.length) {
  const states = new Map(getGovernanceConfig().capabilityStates);
  for (const id of ENABLED_CAPS) {
    if (states.has(id)) states.set(id, "enabled");
    else {
      // Unknown id: log it so the operator knows it didn't take effect,
      // but do NOT auto-enable (fail-closed per Phase F §3).
      console.warn(`[governance] GATE_AGENT_READ_CAPS_ENABLE: unknown capability '${id}' — not enabled`);
    }
  }
  config = { ...config, capabilityStates: states };
}

export function getGovernanceConfig(): GovernanceConfig {
  return config;
}

export function setGovernanceConfig(next: Partial<GovernanceConfig> & { enabledCapabilities?: Set<string> }): void {
  config = {
    ...config,
    ...next,
    enabledCapabilities: next.enabledCapabilities ? new Set(next.enabledCapabilities) : config.enabledCapabilities,
  };
  // Sync the capability-state store from an explicitly provided enabled set.
  // Only known capabilities are marked enabled (unknown ids fail closed at
  // the gateway regardless). This keeps `enabledCapabilities` and
  // `capabilityStates` consistent — the state store is the source of truth.
  if (next.enabledCapabilities) {
    for (const id of next.enabledCapabilities) {
      if (config.capabilityStates.has(id)) config.capabilityStates.set(id, "enabled");
    }
  }
}

/** Is a specific capability currently invocable under active governance? */
export function isCapabilityGovernanceAllowed(capabilityId: string): boolean {
  if (!config.enforced) return true; // compat mode: governance not yet activated
  return config.capabilityStates.get(capabilityId) === "enabled";
}

export interface TransitionResult {
  ok: boolean;
  capabilityId: string;
  from: LifecycleState | null;
  to: LifecycleState | null;
  error?: string;
}

/**
 * Apply a validated lifecycle transition to a capability (admin API only).
 * Unknown capabilities and invalid transitions fail closed. On success the
 * derived enabledCapabilities set + audit fields are updated.
 */
export function transitionCapabilityState(
  capabilityId: string,
  to: string,
  meta: { by: string; reason: string },
): TransitionResult {
  if (!LIFECYCLE_STATES.includes(to as LifecycleState)) {
    return { ok: false, capabilityId, from: null, to: null, error: `unknown lifecycle state '${to}'` };
  }
  const from = config.capabilityStates.get(capabilityId);
  if (from === undefined) {
    return { ok: false, capabilityId, from: null, to: null, error: "unknown capability (fail closed)" };
  }
  try {
    assertValidTransition(from, to as LifecycleState);
  } catch (err) {
    return { ok: false, capabilityId, from, to: to as LifecycleState, error: (err as Error).message };
  }
  config.capabilityStates.set(capabilityId, to as LifecycleState);
  // Keep the derived enabled set in sync.
  const enabled = new Set<string>();
  for (const [id, state] of config.capabilityStates) if (state === "enabled") enabled.add(id);
  config.enabledCapabilities = enabled;
  config.lastChangedBy = meta.by;
  config.lastChangedAt = new Date().toISOString();
  config.lastChangeReason = meta.reason;
  return { ok: true, capabilityId, from, to: to as LifecycleState };
}

/** Toggle Level-1 enforcement (admin decision, audited). */
export function setEnforced(enforced: boolean, meta: { by: string; reason: string }): void {
  config.enforced = enforced;
  config.lastChangedBy = meta.by;
  config.lastChangedAt = new Date().toISOString();
  config.lastChangeReason = meta.reason;
}

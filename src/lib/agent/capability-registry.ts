// src/lib/agent/capability-registry.ts
// Phase F §3: CAPABILITY GOVERNANCE MODEL.
//
// This is the authoritative governance definition of an agent capability —
// distinct from (A) the endpoint inventory, (B) the agent tool registry, and
// (C) the runtime exposure manifest. It is the layer an administrator governs;
// it is NEVER sent wholesale to the LLM.
//
// Key invariants (Phase F §3, §10):
//   - Every capability has a stable identity + explicit policy metadata.
//   - Lifecycle states are explicit; transitions are validated.
//   - `approved` != `enabled`. `enabled` != available to every role.
//   - Default state is `review_required`. Nothing is auto-enabled.
//   - `rejected`/`deprecated` are never exposed. Unknown IDs fail closed.
//   - Governance does NOT replace the permission engine (role grants) — it
//     layers lifecycle + individual policy on top of it.

import type { AgentToolIdentity } from "../../../model-runtime/permission-engine";

// ── Lifecycle ────────────────────────────────────────────────────────────────
export const LIFECYCLE_STATES = [
  "candidate",
  "review_required",
  "approved",
  "enabled",
  "disabled",
  "rejected",
  "deprecated",
] as const;
export type LifecycleState = (typeof LIFECYCLE_STATES)[number];

/** Only this state is exposed to the model / invocable. */
export const EXPOSED_STATES: ReadonlySet<LifecycleState> = new Set(["enabled"]);

/**
 * Valid lifecycle transitions. Everything else throws (fail closed).
 * Design: a capability must be reviewed before approval; only an approved
 * capability can be enabled; disabled/rejected/deprecated are terminal-ish
 * (can be re-reviewed but not re-enabled without re-approval).
 */
export const VALID_LIFECYCLE_TRANSITIONS: Record<LifecycleState, readonly LifecycleState[]> = {
  candidate: ["review_required", "rejected", "deprecated"],
  review_required: ["approved", "rejected", "disabled", "deprecated"],
  approved: ["enabled", "disabled", "deprecated"],
  enabled: ["disabled", "deprecated"],
  disabled: ["review_required", "deprecated"],
  rejected: ["review_required", "deprecated"],
  deprecated: [], // terminal
};

export class InvalidTransitionError extends Error {
  constructor(from: LifecycleState, to: LifecycleState) {
    super(`Invalid capability lifecycle transition: ${from} -> ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function assertValidTransition(from: LifecycleState, to: LifecycleState): void {
  if (!VALID_LIFECYCLE_TRANSITIONS[from]?.includes(to)) {
    throw new InvalidTransitionError(from, to);
  }
}

export function isValidTransition(from: LifecycleState, to: LifecycleState): boolean {
  return VALID_LIFECYCLE_TRANSITIONS[from]?.includes(to) ?? false;
}

// ── Risk / scope / recommendation ────────────────────────────────────────────
export type CapabilityRisk = "read" | "sensitive_read" | "write" | "critical";
export type CapabilityScope = "own" | "assigned" | "department" | "institution" | "system" | "none";

/** Admin-facing recommendation: what is SAFE to approve. */
export type CapabilityRecommendation =
  | "safe_to_approve" // read, low-risk, self/assigned/institution scoped
  | "needs_explicit_approval" // sensitive read — requires step-up + audit
  | "keep_gated" // write/proposal — must flow through draft_action approval
  | "keep_disabled"; // critical or system-internals

// ── The governance record ────────────────────────────────────────────────────
export interface CapabilityRecord {
  /** Stable unique identity (== AgentToolIdentity). */
  id: string;
  /** Owning business/technical domain (router domain). */
  domain: string;
  name: string;
  description: string;
  /** Existing handler mapping (toolGateway case or role-dir export). */
  handler: string;
  /** Traceable endpoint origin, if any (advisory). */
  sourceEndpoints: string[];
  /** Proposed role grants (informational; the permission engine is authoritative). */
  allowedRoles: string[];
  /** Explicit denials. */
  deniedRoles: string[];
  scope: CapabilityScope;
  risk: CapabilityRisk;
  approvalRequired: boolean;
  stepUpRequired: boolean;
  /** Strict input contract (compact; detailed policy stays server-side). */
  argumentSchema: Record<string, unknown>;
  auditEvents: string[];
  /** Capability/policy dependencies. */
  dependencies: string[];
  state: LifecycleState;
  owner: string;
  reviewEvidence: string;
  recommendation: CapabilityRecommendation;
}

// ── Derivation helpers ───────────────────────────────────────────────────────
/** Derive the router domain from a tool name (2nd token, "general" fallback). */
export function domainOfTool(name: string): string {
  const parts = name.split("_");
  return parts[1] && parts[1].length > 2 ? parts[1] : "general";
}

/** Sensitive-read tool substrings (audit, security, credentials, ueba). */
const SENSITIVE = /audit|security|credential|token|ueba|compliance|backup|retention|session|password|lockout/i;

export function riskOfTool(name: string): CapabilityRisk {
  if (name === "draft_action" || name.startsWith("prepare_")) return "write";
  if (SENSITIVE.test(name)) return "sensitive_read";
  return "read";
}

export function scopeOfTool(name: string): CapabilityScope {
  if (name.startsWith("get_student_")) return "own";
  if (name.startsWith("get_sysadmin_")) return "system";
  if (name.startsWith("get_faculty_") || name.startsWith("get_hod_") || name.startsWith("get_staff_"))
    return "assigned";
  // generic campus-wide reads
  if (name === "get_pending_items" || name === "get_unnoted_circulars" || name === "explain_workflow_status")
    return "institution";
  return "assigned";
}

export function recommendationOf(risk: CapabilityRisk, scope: CapabilityScope): CapabilityRecommendation {
  switch (risk) {
    case "write":
      // Writes must flow through the existing draft_action approval workflow.
      return "keep_gated";
    case "sensitive_read":
      return "needs_explicit_approval";
    case "read":
      // Low-risk self/institution reads are safe to approve; system reads are not.
      return scope === "system" ? "needs_explicit_approval" : "safe_to_approve";
    default:
      return "keep_disabled";
  }
}

/**
 * Build a governance record for a capability. State is ALWAYS review_required
 * by default — this function never enables anything. The `recommendation`
 * tells an administrator what is safe to approve.
 */
export function buildCapabilityRecord(
  id: string,
  opts: { allowedRoles?: string[]; sourceEndpoints?: string[]; dependencies?: string[]; description?: string } = {},
): CapabilityRecord {
  const risk = riskOfTool(id);
  const scope = scopeOfTool(id);
  const recommendation = recommendationOf(risk, scope);
  const isWrite = risk === "write";
  const isSensitive = risk === "sensitive_read";
  return {
    id,
    domain: domainOfTool(id),
    name: id.replace(/_/g, " "),
    description: opts.description ?? `${id} (risk=${risk}, scope=${scope})`,
    handler: isWrite ? "toolGateway.draft_action" : `toolGateway:${id}`,
    sourceEndpoints: opts.sourceEndpoints ?? [],
    allowedRoles: opts.allowedRoles ?? [],
    deniedRoles: [],
    scope,
    risk,
    approvalRequired: isWrite || isSensitive,
    stepUpRequired: isSensitive || id.startsWith("prepare_") && SENSITIVE.test(id),
    argumentSchema: {},
    auditEvents: isWrite ? ["draft.emitted", "execution.completed"] : ["execution.completed"],
    dependencies: opts.dependencies ?? [],
    state: "review_required", // never auto-enabled
    owner: "agent-governance",
    reviewEvidence: "derived from permission-engine family + tool semantics",
    recommendation,
  };
}

/** Build records for a set of tool identities (default state: review_required). */
export function buildCapabilityRecords(ids: readonly string[], opts?: Parameters<typeof buildCapabilityRecord>[1]): CapabilityRecord[] {
  return ids.map((id) => buildCapabilityRecord(id, opts));
}

// ── Registry (in-memory, fail-closed lookups) ────────────────────────────────
export interface CapabilityRegistry {
  records: Map<string, CapabilityRecord>;
}

export function createRegistry(records: CapabilityRecord[]): CapabilityRegistry {
  const map = new Map<string, CapabilityRecord>();
  for (const r of records) {
    if (map.has(r.id)) throw new Error(`duplicate capability identity: ${r.id}`);
    map.set(r.id, r);
  }
  return { records: map };
}

/**
 * Look up a capability. FAILS CLOSED: an unknown id returns null so callers
 * must treat it as "not a known capability" and deny, never as "no policy".
 */
export function getCapability(registry: CapabilityRegistry, id: string): CapabilityRecord | null {
  return registry.records.get(id) ?? null;
}

/** Is this capability exposed (state === enabled)? */
export function isCapabilityExposed(record: CapabilityRecord | null): boolean {
  return !!record && EXPOSED_STATES.has(record.state);
}

// Type the identity for convenience.
export type { AgentToolIdentity };

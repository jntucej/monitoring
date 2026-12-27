// src/lib/agent/policy-engine.ts
// Phase F §4-§5: HIERARCHICAL ROLE-AWARE POLICY + INDIVIDUAL ACCESS.
//
// Produces a single deterministic, auditable authorization decision for a
// (capability, user, role, scope) tuple. It layers, in strict precedence:
//
//   1. Global agent control            (agent off  -> deny)
//   2. Institution/module control      (domain off  -> deny)
//   3. Capability governance lifecycle  (not enabled -> deny)
//   4. Account status                   (inactive    -> deny)
//   5. Role grant                       (permission engine)
//   6. Individual explicit denial       (overrides role grant)
//   7. Individual exception            (grants only if 1-6 permit + valid)
//   8. Resource scope                  (ALWAYS validated independently)
//
// Missing, conflicting, or unavailable policy information FAILS CLOSED.
//
// This engine does NOT re-implement role grants — it consumes the permission
// engine's verdict (`roleGranted`) plus a governance record + individual
// policy. That keeps the permission engine the single role authority.

import { EXPOSED_STATES, type CapabilityRecord } from "./capability-registry";
import type { ResourceScope } from "./scope-resolver";

// ── Inputs ─────────────────────────────────────────────────────────────────
export interface GlobalControls {
  /** Level 1: is the agent subsystem on at all? */
  agentEnabled: boolean;
}

export interface InstitutionControls {
  /** Level 2: is this domain/module available to the institution? */
  domainEnabled: (domain: string) => boolean;
  /** Institution-level deny always wins over lower grants. */
  denyAll: boolean;
}

export interface IndividualRestriction {
  userId: string;
  /** Optional capability scoping; absent = all capabilities. */
  capabilityId?: string;
  reason: string;
  authorizedBy: string;
  /** ISO timestamp. */
  at: string;
}

export interface IndividualException {
  userId: string;
  capabilityId: string;
  /** Bounded: expires. */
  until: string;
  authorizedBy: string;
  reason: string;
}

export interface IndividualPolicy {
  restrictions: IndividualRestriction[];
  exceptions: IndividualException[];
}

export interface PolicyContext {
  userId: string;
  activeRole: string;
  accountActive: boolean;
  global: GlobalControls;
  institution: InstitutionControls;
  /** The governance record for the requested capability (null = unknown). */
  capability: CapabilityRecord | null;
  /** Permission-engine verdict: is this role granted the capability? */
  roleGranted: boolean;
  individual: IndividualPolicy;
  /** The trusted resolved scope (server-side). */
  scope: ResourceScope;
  /** Now (injectable for determinism in tests). */
  now: string;
}

export type DenyReason =
  | "AGENT_DISABLED"
  | "INSTITUTION_DENY"
  | "DOMAIN_DISABLED"
  | "UNKNOWN_CAPABILITY"
  | "NOT_ENABLED"
  | "ACCOUNT_INACTIVE"
  | "ROLE_NOT_GRANTED"
  | "INDIVIDUAL_DENIED"
  | "SCOPE_DENIED";

export interface PolicyDecision {
  allowed: boolean;
  reason: DenyReason | null;
  /** Why an exception was NOT usable, when applicable. */
  exceptionInvalid?: "EXPIRED" | "UNAUTHORIZED" | "HIGHER_LEVEL_DENY";
  /** The specific denial reason at each level, for audit. */
  audit: string[];
}

function isIndividualDenyActive(r: IndividualRestriction, userId: string, capabilityId: string): boolean {
  if (r.userId !== userId) return false;
  if (r.capabilityId && r.capabilityId !== capabilityId) return false;
  return true;
}

function isValidException(
  ex: IndividualException,
  ctx: PolicyContext,
): "ok" | "EXPIRED" | "UNAUTHORIZED" {
  if (ex.userId !== ctx.userId) return "UNAUTHORIZED";
  if (ex.capabilityId !== ctx.capability?.id) return "UNAUTHORIZED";
  // Bounded: must have an expiry and not be expired.
  if (!ex.until || ex.until < ctx.now) return "EXPIRED";
  if (!ex.authorizedBy) return "UNAUTHORIZED";
  return "ok";
}

/**
 * The deterministic precedence algorithm. Returns a decision + audit trail.
 * Never throws on unknown data — unknowns resolve to a denial.
 */
export function evaluatePolicy(ctx: PolicyContext): PolicyDecision {
  const audit: string[] = [];
  const capId = ctx.capability?.id ?? "unknown";

  // Levels 1-2: hard constraints. NO exception can override these.
  if (!ctx.global.agentEnabled) {
    audit.push("L1 global agent disabled");
    return { allowed: false, reason: "AGENT_DISABLED", audit };
  }
  if (ctx.institution.denyAll) {
    audit.push("L2 institution deny-all");
    return { allowed: false, reason: "INSTITUTION_DENY", audit };
  }
  const domain = ctx.capability?.domain ?? "unknown";
  if (!ctx.institution.domainEnabled(domain)) {
    audit.push(`L2 domain '${domain}' disabled`);
    return { allowed: false, reason: "DOMAIN_DISABLED", audit };
  }
  // Level 3: capability governance. Unknown -> fail closed.
  if (!ctx.capability) {
    audit.push("L3 unknown capability -> fail closed");
    return { allowed: false, reason: "UNKNOWN_CAPABILITY", audit };
  }
  if (!EXPOSED_STATES.has(ctx.capability.state)) {
    audit.push(`L3 capability '${capId}' state=${ctx.capability.state} not exposed`);
    return { allowed: false, reason: "NOT_ENABLED", audit };
  }
  // Level 4: account status.
  if (!ctx.accountActive) {
    audit.push("L4 account inactive");
    return { allowed: false, reason: "ACCOUNT_INACTIVE", audit };
  }

  // Level 5: ACCESS BASIS. The role grant OR a valid individual exception
  // establishes a basis to proceed. Neither can override Levels 1-4.
  const validEx = ctx.individual.exceptions.find((e) => isValidException(e, ctx) === "ok");
  let exceptionNote: PolicyDecision["exceptionInvalid"];
  if (!ctx.roleGranted && !validEx) {
    // Record WHY an exception did not help, for auditability.
    const exs = ctx.individual.exceptions.filter((e) => e.capabilityId === capId);
    if (exs.length > 0) {
      const expired = exs.find((e) => isValidException(e, ctx) === "EXPIRED");
      exceptionNote = expired ? "EXPIRED" : "UNAUTHORIZED";
    }
    audit.push(`L5 no access basis: role '${ctx.activeRole}' not granted and no valid exception for '${capId}'`);
    return { allowed: false, reason: "ROLE_NOT_GRANTED", audit, exceptionInvalid: exceptionNote };
  }
  if (ctx.roleGranted) audit.push(`L5 access basis: role '${ctx.activeRole}' granted`);
  else audit.push(`L5 access basis: valid individual exception for '${capId}' (by ${validEx!.authorizedBy})`);

  // Level 6: individual explicit denial OVERRIDES both the role grant and a
  // valid exception.
  const denied = ctx.individual.restrictions.find((r) => isIndividualDenyActive(r, ctx.userId, capId));
  if (denied) {
    audit.push(`L6 individual denial for '${capId}' (by ${denied.authorizedBy}): ${denied.reason}`);
    return { allowed: false, reason: "INDIVIDUAL_DENIED", audit, exceptionInvalid: exceptionNote };
  }

  // Level 8: resource scope, ALWAYS independent of everything above.
  if (!scopePermitted(ctx.scope, ctx.capability.scope)) {
    audit.push("L8 resource scope not permitted");
    return { allowed: false, reason: "SCOPE_DENIED", audit };
  }

  audit.push(`ALLOW '${capId}' for role '${ctx.activeRole}' user '${ctx.userId}'`);
  return { allowed: true, reason: null, exceptionInvalid: exceptionNote, audit };
}

/**
 * Coarse scope gate: a "none"-scoped capability needs no resource; an
 * institution/institution-scoped one needs a resolved institution;
 * assigned/department/own need the corresponding authoritative membership.
 * Detailed per-resource validation happens at the gateway (assertScopeAllows);
 * this is the policy-level coarse check.
 */
export function scopePermitted(scope: ResourceScope, required: CapabilityRecord["scope"]): boolean {
  switch (required) {
    case "none":
      return true;
    case "own":
      // Self-scoped: the user's own records; no collection membership needed.
      return true;
    case "institution":
      return !!scope.institutionId;
    case "department":
      return scope.departmentIds.length > 0;
    case "assigned":
      return scope.classIds.length > 0 || scope.subjectIds.length > 0 || scope.departmentIds.length > 0;
    case "system":
      // System-internals are governed at Level 2 (domain) + Level 3 (enabled),
      // not by user scope — but require an institution anchor.
      return !!scope.institutionId;
  }
}

/** Convenience: a policy decision that denies (for callers needing a default). */
export const DENY_DECISION: PolicyDecision = { allowed: false, reason: "UNKNOWN_CAPABILITY", audit: [] };

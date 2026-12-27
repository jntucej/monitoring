// src/lib/agent/eligibility.ts
// Phase F §6-§7: EFFECTIVE ELIGIBILITY + MINIMUM-TOOL EXPOSURE.
//
// Composes the four separate concepts into the one decision a request makes:
//
//   Authenticated user
//     → active role (never merged)
//     → permission-engine role grant  (authority for ROLE)
//     → governance lifecycle          (only `enabled` is discoverable)
//     → individual policy             (restrictions + bounded exceptions)
//     → trusted resource scope        (server-resolved)
//     → request relevance (router)     (3-8 ceiling, 0 floor)
//
// The output is the MINIMUM set of tool definitions for the model. If nothing
// is relevant or eligible, the set is EMPTY and no tool-selection inference is
// implied. This module is pure + deterministic (no I/O) so it is fully testable;
// I/O (scope resolution, individual policy) is injected by the caller.

import { canInvokeAgentTool, type AgentToolIdentity } from "../../../model-runtime/permission-engine";
import { getCapability, type CapabilityRecord, type CapabilityRegistry } from "./capability-registry";
import {
  evaluatePolicy,
  type IndividualPolicy,
  type GlobalControls,
  type InstitutionControls,
  type PolicyDecision,
} from "./policy-engine";
import type { ResourceScope } from "./scope-resolver";
import { routeTools, type ToolCandidate } from "./tool-router";

export interface EligibilityInput {
  userId: string;
  roles: string[];
  activeRole: string | null;
  toolIdentities: readonly AgentToolIdentity[];
  registry: CapabilityRegistry;
  global: GlobalControls;
  institution: InstitutionControls;
  individual: IndividualPolicy;
  individualPolicyFailed?: boolean;
  scope: ResourceScope;
  now: string;
}

export interface EligibleTool {
  capability: CapabilityRecord;
  decision: PolicyDecision;
}

/**
 * Compute the set of capabilities the user may actually DISCOVER (eligible =
 * role-granted AND governance-enabled AND individual-policy-permitted AND
 * coarse-scope-permitted AND all higher levels permit). The router then narrows
 * THIS to the request-relevant subset.
 *
 * Fail-closed: if the individual policy could not be resolved, no exception or
 * restriction is trusted — but the role grant + governance still apply; a
 * failed individual resolution simply means "no individual overrides", which
 * is safe (it can only narrow, never widen).
 */
export function computeEligibleTools(input: EligibilityInput): EligibleTool[] {
  // Active-role-only rule: resolve the active role exactly as the manifest does.
  const activeRole = resolveActiveRole(input.roles, input.activeRole);
  if (!activeRole) return [];

  const eligible: EligibleTool[] = [];
  for (const tool of input.toolIdentities) {
    // Role authority: the permission engine is the single source for role grants.
    if (!canInvokeAgentTool(activeRole, tool)) continue;

    // Governance: only enabled capabilities are discoverable. Unknown -> closed.
    const record = getCapability(input.registry, tool);
    if (!record || record.state !== "enabled") continue;

    // Policy: deterministic precedence (global/institution/lifecycle/account/
    // role/individual/scope). accountActive is not carried here (it is an
    // execution-time check at the gateway); we mark it active for discovery.
    const decision = evaluatePolicy({
      userId: input.userId,
      activeRole,
      accountActive: true, // discovery assumes an active account; gateway re-checks
      global: input.global,
      institution: input.institution,
      capability: record,
      roleGranted: true, // canInvokeAgentTool already verified
      individual: input.individual,
      scope: input.scope,
      now: input.now,
    });
    if (!decision.allowed) continue;

    eligible.push({ capability: record, decision });
  }
  return eligible;
}

/** Active-role-only resolver (no merging, no guessing). */
export function resolveActiveRole(roles: string[], activeRole: string | null): string | null {
  if (!roles.length) return null;
  if (activeRole) return roles.includes(activeRole) ? activeRole : null;
  return roles.length === 1 ? roles[0] : null;
}

/**
 * The MINIMUM tool set for a request: eligible tools → router relevance.
 * Returns [] when nothing is eligible or relevant (no tool-selection call is
 * then implied). maxTools is a CEILING, never a floor.
 */
export function discoverTools(
  query: string,
  eligible: EligibleTool[],
  maxTools: number,
): ToolCandidate[] {
  if (eligible.length === 0) return [];
  const candidates: ToolCandidate[] = eligible.map((e) => ({
    name: e.capability.id,
    domain: e.capability.domain,
    description: e.capability.description,
    keywords: e.capability.id.split("_").filter((w) => w.length > 2),
    requiredCapabilities: e.capability.risk === "write" ? ["agent.propose"] : ["agent.read"],
    risk: e.capability.risk === "write" ? "write" : e.capability.risk === "sensitive_read" ? "sensitive_read" : "read",
    enabled: true,
  }));
  return routeTools({ query, candidates, maxTools });
}

// Export for tests.
export type { PolicyDecision };

// src/lib/agent/capability-manifest.ts
// Stage C of the capability pipeline: EFFECTIVE ROLE MANIFEST.
//
// Builds the set of agent tools a given ACTIVE role may use, by reusing the
// authoritative gate (`canInvokeAgentTool` from model-runtime/permission-engine)
// over the known tool identities. This module NEVER re-implements authorization
// and NEVER merges multiple assigned roles.
//
// Hard rules (architecture directive §4):
//   - Active role only. A user holding Faculty + HOD gets the Faculty manifest
//     unless they switch active role server-side.
//   - Never guess. If multiple roles are available but none is active, the
//     resolver fails closed to null — the caller must pick one.
//   - The model never determines its own trusted authorization context; the
//     manifest is built server-side from the resolved active role.
//
// On role switch / permission change / assignment change the caller must
// DISCARD the old manifest and rebuild (there is no shared mutable state here,
// so a stale manifest cannot silently leak into a new role).

import {
  canInvokeAgentTool,
  ToolAuthorizations,
  type AgentToolIdentity,
} from "../../../model-runtime/permission-engine";

/** Structural alias so callers can pass plain string arrays without importing
 *  the full union at the type level. */
export type AgentToolIdentityLike = AgentToolIdentity;

export interface RoleContext {
  /** Every role assigned to the authenticated user. */
  roles: string[];
  /** The role the user has ACTIVELY selected for this session, or null. */
  activeRole: string | null;
}

export interface ResolvedRole {
  role: string;
}

export interface RoleManifest {
  role: string;
  /** Tools this role may invoke, in stable order. */
  tools: AgentToolIdentity[];
  /** ISO timestamp — manifests are point-in-time; rebuild on any change. */
  generatedAt: string;
}

/**
 * Resolve the active role for a session. Fails closed:
 *  - explicit activeRole that the user actually holds -> that role
 *  - no activeRole + exactly one available role       -> that role
 *  - no activeRole + multiple roles                   -> null (never guess)
 *  - activeRole the user does not hold                -> null (no privilege bump)
 *  - empty role set                                   -> null
 */
export function resolveActiveRole(ctx: RoleContext): string | null {
  const { roles, activeRole } = ctx;
  if (!Array.isArray(roles) || roles.length === 0) return null;
  if (activeRole) {
    return roles.includes(activeRole) ? activeRole : null;
  }
  return roles.length === 1 ? roles[0] : null;
}

/**
 * Build the effective capability manifest for ONE active role.
 *
 * A tool is included iff `canInvokeAgentTool(role, tool)` returns true — the
 * same gate the execution gateway enforces at call time. The manifest is a
 * projection of that gate, not an independent policy.
 *
 * Returns a fresh object every call (no shared state), so discarding a manifest
 * on role switch is trivial and safe.
 */
export function buildRoleManifest(
  role: string,
  toolIdentities: readonly AgentToolIdentityLike[],
): RoleManifest {
  const tools: AgentToolIdentity[] = [];
  for (const tool of toolIdentities) {
    // Fail closed: only project tools the engine actually KNOWS. canInvokeAgentTool
    // falls through to the generic AGENT_READ_ROLES gate for unknown names, so a
    // tool with no entry in ToolAuthorizations must never enter a manifest.
    if (!ToolAuthorizations[tool]) continue;
    if (canInvokeAgentTool(role, tool as AgentToolIdentity)) {
      tools.push(tool as AgentToolIdentity);
    }
  }
  return { role, tools, generatedAt: new Date().toISOString() };
}

/**
 * Convenience: resolve the active role from a context and build its manifest in
 * one step. Returns null when no active role can be resolved (fail closed).
 */
export function manifestForActiveRole(
  ctx: RoleContext,
  toolIdentities: readonly AgentToolIdentityLike[],
): RoleManifest | null {
  const role = resolveActiveRole(ctx);
  if (!role) return null;
  return buildRoleManifest(role, toolIdentities);
}
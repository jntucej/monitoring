// src/lib/agent/user-context-resolver.ts
// Phase H §2.1: TRUSTED USER-CONTEXT RESOLUTION.
//
// Resolves, ONCE per request, the server-owned context that flows through the
// pipeline. The model and arbitrary request fields NEVER supply identity,
// role, institution, department, or assignment facts — those come from the
// verified AuthContext + authoritative scope resolver + individual policy.
//
// The result is a compact, opaque reference (NOT the full profile / permission
// matrix / assignment list) that downstream stages consume without re-serializing.

import type { AuthContext } from "@/lib/authContext";
import {
  resolveResourceScope,
  postgresScopeReader,
  type ResourceScope,
} from "./scope-resolver";
import { resolveActiveRole } from "./capability-manifest";
import { resolveIndividualPolicy, type IndividualPolicySource } from "./individual-policy";
import { getGovernanceConfig } from "./governance-config";

export interface TrustedUserContext {
  /** Opaque user reference (auth.userId) — not a PII dump. */
  userRef: string;
  /** The EXPLICITLY active role. null when unresolved (fail closed upstream). */
  activeRole: string | null;
  /** All roles the user holds (for display only; never merged into grants). */
  heldRoles: string[];
  /** Institution reference (server-resolved; may be null). */
  institutionRef: string | null;
  /** Authoritative resource scope (classes/subjects/departments the user may touch). */
  scope: ResourceScope;
  /** Individual restrictions/exceptions (trusted source; empty + failed flag on error). */
  individual: { restrictions: unknown[]; exceptions: unknown[]; failed: boolean };
  /** Versioned so repeated prompts don't churn. */
  contextVersion: 1;
}

export interface ResolveContextDeps {
  /** Injected for offline tests; defaults to the postgres reader. */
  scopeReader?: (auth: AuthContext) => Promise<ResourceScope>;
  /** Individual-policy source (defaults to the governance-configured one). */
  individualSource?: IndividualPolicySource;
}

/**
 * Resolve the trusted context for one request. Fail closed on scope or
 * individual-policy resolution errors: the caller must deny / clarify rather
 * than proceed with an incomplete picture.
 */
export async function resolveTrustedContext(
  auth: AuthContext,
  activeRole: string | null,
  deps: ResolveContextDeps = {},
): Promise<TrustedUserContext> {
  const scopeReader = deps.scopeReader ?? ((a: AuthContext) => resolveResourceScope(a, postgresScopeReader));
  const individualSource = deps.individualSource ?? getGovernanceConfig().individualSource;

  const scope = await scopeReader(auth);

  let individual: TrustedUserContext["individual"];
  if (individualSource) {
    const resolved = await resolveIndividualPolicy(auth.userId, individualSource);
    individual = { restrictions: resolved.policy.restrictions, exceptions: resolved.policy.exceptions, failed: resolved.failed };
  } else {
    individual = { restrictions: [], exceptions: [], failed: false };
  }

  return {
    userRef: auth.userId,
    activeRole,
    heldRoles: auth.roles ?? [auth.role],
    institutionRef: scope.institutionId,
    scope,
    individual,
    contextVersion: 1,
  };
}

export { resolveActiveRole };

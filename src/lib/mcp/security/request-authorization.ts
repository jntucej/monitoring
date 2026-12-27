// src/lib/mcp/security/request-authorization.ts
// Per-request authorization for the external MCP gateway — Phase 2.
//
// Zero-trust model: Access = f(User, Client, Role, Assignment, Resource,
// Scope, Policy). Every request is authorized against the AUTHENTICATED
// context. Client-provided identity, role, department, or scope values are
// NEVER trusted — the context fields below are populated only from verified
// credentials and authoritative CEJOS sources (see the gateway wiring).
//
// Decision order (fail-closed):
//   1. Global external MCP kill switch        → deny "external_mcp_disabled"
//   2. Client identity present                → deny "missing_client_identity"
//   3. Client status active                   → deny "client_suspended"/"client_revoked"
//   4. User account active                    → deny "user_not_active"
//   5. Tool registered in external registry   → deny "unregistered_tool"
//   6. Caller role in tool's role family      → deny "role_not_in_tool_family"
//   7. Client holds the tool's scope          → deny "missing_scope"
//   8. Otherwise                              → allow
//
// Role-only grants are insufficient: a tool's role family and scope are both
// required. Self-scoped tools (student.get_*, faculty.get_*) additionally
// require the caller to be a member of that family.

import { isExternalReadOnlyTool } from "../external-read-only-registry";

// ── Types ────────────────────────────────────────────────────────────────────

export type ExternalClientStatus = "active" | "suspended" | "revoked";

export interface ExternalRequestContext {
  /** Authenticated CEJOS user id (from verified credentials). */
  userId: string;
  /** Authoritative primary role (from the DB, not the token claim). */
  role: string;
  /** All authoritative roles the user holds. */
  roles: string[];
  /** Authoritative department id (for cross-department isolation). */
  departmentId: string | null;
  /** Registered external client id, or null when no client identity. */
  clientId: string | null;
  /** Scopes granted to the registered client. */
  clientScopes: string[];
  /** Status of the registered client. */
  clientStatus?: ExternalClientStatus;
  /** Account status of the user. */
  userStatus?: string;
  /** The tool the client is invoking. */
  toolName: string;
  /** Resource category derived from the tool (for audit/metrics). */
  resourceCategory: string | null;
  /** Global kill-switch state (independent of client records). */
  externalMcpDisabled?: boolean;
}

export interface AuthorizationDecision {
  allowed: boolean;
  /** Null when allowed; a stable machine-readable reason when denied. */
  reason: string | null;
  /** The scope(s) the tool required (for audit). */
  requiredScopes: string[];
  /** The role family the tool belongs to (for audit). */
  roleFamily: string | null;
}

// ── Tool → scope / role-family mapping ──────────────────────────────────────
//
// Derived from the external read-only registry's naming convention
// (domain.get_resource). The domain prefix determines the required scope and
// the role family that may invoke the tool. This mapping is the single
// source of truth for external scope enforcement; it must stay in sync with
// src/lib/mcp/register-external-tools.ts.

export interface ToolPolicy {
  /** Scope the client must hold to invoke the tool. */
  scope: string;
  /** Role family allowed to invoke the tool. */
  roleFamily: string;
  /** Resource category for audit/metrics. */
  resourceCategory: string;
}

const DOMAIN_POLICIES: Record<string, ToolPolicy> = {
  academic: { scope: "academic:read", roleFamily: "academic", resourceCategory: "academic" },
  faculty: { scope: "faculty:read", roleFamily: "faculty", resourceCategory: "faculty" },
  student: { scope: "student:read", roleFamily: "student", resourceCategory: "student" },
  profile: { scope: "profile:read", roleFamily: "profile", resourceCategory: "profile" },
};

// Role families that may invoke each domain. A tool's family must contain at
// least one of the caller's roles. "academic" and "profile" are broad
// (any authenticated role with the scope); domain-specific families are
// restricted to their members.
const FAMILY_MEMBERS: Record<string, string[]> = {
  academic: [
    "student", "faculty", "hod", "dean", "principal", "vice_principal",
    "admin", "sysadmin", "parent", "guardian", "controller_examinations",
    "addl_controller_academic", "addl_controller_results",
  ],
  faculty: ["faculty", "hod", "dean", "principal", "vice_principal", "admin", "sysadmin"],
  student: ["student", "parent", "guardian", "faculty", "hod", "admin", "sysadmin", "principal"],
  profile: [
    "student", "faculty", "hod", "dean", "principal", "vice_principal",
    "admin", "sysadmin", "staff", "operator", "parent", "guardian",
    "controller_examinations", "addl_controller_academic", "addl_controller_results",
  ],
};

/**
 * Resolve the scope(s) required to invoke a tool. Returns an empty list for
 * unregistered tools (default deny).
 */
export function resolveExternalScopes(toolName: string): string[] {
  const policy = getToolPolicy(toolName);
  return policy ? [policy.scope] : [];
}

function getToolPolicy(toolName: string): ToolPolicy | null {
  const domain = toolName.split(".")[0];
  if (!domain) return null;
  return DOMAIN_POLICIES[domain] ?? null;
}

function getRoleFamily(toolName: string): string | null {
  const policy = getToolPolicy(toolName);
  return policy ? policy.roleFamily : null;
}

// ── Decision ─────────────────────────────────────────────────────────────────

export function authorizeExternalRequest(
  context: ExternalRequestContext,
): AuthorizationDecision {
  const toolName = context.toolName;
  const policy = getToolPolicy(toolName);
  const roleFamily = getRoleFamily(toolName);
  const requiredScopes = policy ? [policy.scope] : [];

  // 1. Global kill switch — fails closed before anything else.
  if (context.externalMcpDisabled) {
    return deny("external_mcp_disabled", requiredScopes, roleFamily);
  }

  // 2. Client identity must be present.
  if (!context.clientId) {
    return deny("missing_client_identity", requiredScopes, roleFamily);
  }

  // 3. Client status must be active.
  if (context.clientStatus === "suspended") {
    return deny("client_suspended", requiredScopes, roleFamily);
  }
  if (context.clientStatus === "revoked") {
    return deny("client_revoked", requiredScopes, roleFamily);
  }

  // 4. User account must be active.
  if (context.userStatus && context.userStatus !== "ACTIVE") {
    return deny("user_not_active", requiredScopes, roleFamily);
  }

  // 5. Tool must be registered in the external read-only registry.
  if (!isExternalReadOnlyTool(toolName)) {
    return deny("unregistered_tool", requiredScopes, roleFamily);
  }

  // 6. Caller's authoritative role must belong to the tool's family.
  if (roleFamily) {
    const members = FAMILY_MEMBERS[roleFamily] ?? [];
    const callerRoles = new Set(context.roles);
    const inFamily = members.some((m) => callerRoles.has(m));
    if (!inFamily) {
      return deny("role_not_in_tool_family", requiredScopes, roleFamily);
    }
  }

  // 7. Client must hold the tool's scope.
  const clientScopes = new Set(context.clientScopes);
  const hasScope = requiredScopes.every((s) => clientScopes.has(s));
  if (!hasScope) {
    return deny("missing_scope", requiredScopes, roleFamily);
  }

  return { allowed: true, reason: null, requiredScopes, roleFamily };
}

function deny(
  reason: string,
  requiredScopes: string[],
  roleFamily: string | null,
): AuthorizationDecision {
  return { allowed: false, reason, requiredScopes, roleFamily };
}
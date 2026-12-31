/**
 * IAM policy — who may use the identity module.
 *
 * The identity module is a *capability* of the existing administrative roles,
 * not an organizational role of its own. Nothing here adds a role: the keys are
 * exactly the keys already registered in `src/lib/roles.ts`, and every role not
 * named below keeps the permissions it already had (none, for IAM).
 *
 * This module is pure and safe to import from the client: it holds no secrets
 * and performs no I/O. Server routes enforce these grants through
 * `withIamAuth()` in `./authz.ts`; client shells use the same table to hide
 * surfaces the caller cannot use.
 *
 * Permission identifiers reuse the catalogue the module already ships in
 * `mock-data.ts` (`view_users`, `manage_users`, `provision_users`,
 * `view_providers`, `manage_sso`, `diagnostics`, `view_audit`, `export_audit`,
 * `view_sessions`, `revoke_sessions`) and extend it with the three
 * administrative capabilities the UI already exposes (`manage_roles`,
 * `manage_permissions`, `manage_imports`, `manage_settings`).
 */

import { ROLES } from "@/lib/roles";

export type IamPermission =
  | "view_users"
  | "manage_users"
  | "provision_users"
  | "manage_imports"
  | "manage_roles"
  | "manage_permissions"
  | "view_providers"
  | "manage_sso"
  | "diagnostics"
  | "view_sessions"
  | "revoke_sessions"
  | "view_audit"
  | "export_audit"
  | "manage_settings";

export interface IamPermissionMeta {
  key: IamPermission;
  label: string;
  category: "identity" | "sso" | "audit" | "session" | "administration";
}

export const IAM_PERMISSION_CATALOGUE: readonly IamPermissionMeta[] = [
  { key: "view_users", label: "View directory", category: "identity" },
  { key: "manage_users", label: "Manage accounts", category: "identity" },
  { key: "provision_users", label: "Provision accounts", category: "identity" },
  { key: "manage_imports", label: "Import & sync", category: "identity" },
  { key: "manage_roles", label: "Manage roles", category: "administration" },
  { key: "manage_permissions", label: "Configure permissions", category: "administration" },
  { key: "view_providers", label: "View providers", category: "sso" },
  { key: "manage_sso", label: "Configure SSO", category: "sso" },
  { key: "diagnostics", label: "Provider diagnostics", category: "sso" },
  { key: "view_sessions", label: "View sessions", category: "session" },
  { key: "revoke_sessions", label: "Revoke sessions", category: "session" },
  { key: "view_audit", label: "View audit log", category: "audit" },
  { key: "export_audit", label: "Export audit log", category: "audit" },
  { key: "manage_settings", label: "IAM settings", category: "administration" },
];

export const IAM_PERMISSIONS: readonly IamPermission[] = IAM_PERMISSION_CATALOGUE.map(
  (p) => p.key
);

/**
 * Sysadmin owns institutional identity infrastructure: every capability.
 */
const SYSADMIN_GRANTS: readonly IamPermission[] = IAM_PERMISSIONS;

/**
 * Admin runs routine user administration AND manages identity/SSO
 * infrastructure (provider config, SSO settings, diagnostics). This was
 * intentionally sysadmin-only in the original matrix, but the admin console
 * surfaces these pages as part of the standard admin workflow in this
 * deployment. Role/permission authoring and audit export remain
 * sysadmin-only. Session revocation is also kept sysadmin-only — admin can
 * *view* sessions but not revoke them.
 */
const ADMIN_GRANTS: readonly IamPermission[] = [
  "view_users",
  "manage_users",
  "provision_users",
  "manage_imports",
  "view_sessions",
  "view_audit",
  "view_providers",
  "manage_sso",
  "diagnostics",
  "manage_settings",
];

const ELEVATED_GRANTS: Record<string, readonly IamPermission[]> = {
  [ROLES.SYSADMIN]: SYSADMIN_GRANTS,
  [ROLES.ADMIN]: ADMIN_GRANTS,
};

/**
 * Every registered role is present. Roles without an elevated grant list are
 * explicitly empty — Principal, HOD, Faculty, Staff, Student and the rest keep
 * exactly the access they had before the IAM module existed.
 */
export const IAM_ROLE_GRANTS: Readonly<Record<string, readonly IamPermission[]>> =
  Object.freeze(
    Object.fromEntries(
      Object.values(ROLES).map((role) => [role, ELEVATED_GRANTS[role] ?? []])
    ) as Record<string, readonly IamPermission[]>
  );

export function iamPermissionsFor(role: string | null | undefined): readonly IamPermission[] {
  if (!role) return [];
  return IAM_ROLE_GRANTS[role] ?? [];
}

export function hasIamPermission(
  role: string | null | undefined,
  permission: IamPermission
): boolean {
  return iamPermissionsFor(role).includes(permission);
}

/**
 * Page-level access table. The shell hides links the caller cannot use, and
 * refuses to render a page reached by direct URL — the API enforces the same
 * grants, so this is presentation only.
 */
export const IAM_PAGE_PERMISSIONS: readonly { prefix: string; permission: IamPermission }[] = [
  { prefix: "/identity/users", permission: "view_users" },
  { prefix: "/identity/provisioning", permission: "provision_users" },
  { prefix: "/identity/imports", permission: "manage_imports" },
  { prefix: "/identity/roles", permission: "manage_roles" },
  { prefix: "/identity/providers", permission: "view_providers" },
  { prefix: "/identity/sso", permission: "manage_sso" },
  { prefix: "/identity/sessions", permission: "view_sessions" },
  { prefix: "/identity/audit", permission: "view_audit" },
  { prefix: "/identity/settings", permission: "manage_settings" },
  // Read-only deterministic failure simulation. Needs only directory view; no
  // mutation, so it stays available to admin (not just sysadmin).
  { prefix: "/identity/scenarios", permission: "view_users" },
  // ── Identity Operations Center (addendum) routes ─────────────────────
  // Order matters: more-specific prefixes first (a "/identity/providers/google"
  // match must not fall through to the bare "/identity/providers" grant).
  { prefix: "/identity/providers/google", permission: "view_providers" },
  { prefix: "/identity/authentication", permission: "manage_sso" },
  { prefix: "/identity/keycloak", permission: "manage_sso" },
  { prefix: "/identity/oidc", permission: "view_providers" },
  { prefix: "/identity/redirects", permission: "manage_sso" },
  { prefix: "/identity/policies", permission: "manage_roles" },
  { prefix: "/identity/onboarding", permission: "provision_users" },
  { prefix: "/identity/identity-links", permission: "view_users" },
  { prefix: "/identity/conflicts", permission: "manage_sso" },
  { prefix: "/identity/access-requests", permission: "manage_roles" },
  { prefix: "/identity/recovery", permission: "view_audit" },
  { prefix: "/identity/diagnostics", permission: "view_sessions" },
  { prefix: "/identity/configuration-history", permission: "view_audit" },
];

export function identityPagePermission(pathname: string): IamPermission | null {
  const match = IAM_PAGE_PERMISSIONS.find(
    (p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`)
  );
  return match?.permission ?? null;
}

export function canOpenIdentityPage(
  role: string | null | undefined,
  pathname: string
): boolean {
  const permission = identityPagePermission(pathname);
  return permission === null ? hasIamPermission(role, "view_users") : hasIamPermission(role, permission);
}

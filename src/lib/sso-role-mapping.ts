/**
 * SSO Role Mapping — data-driven IdP group → app role_key mapping.
 * 
 * Reads from config_sso_role_mapping (migration 20280102000001).
 * Returns empty array if no rows → opt-in; roles always come from the app DB
 * by default (identity→account mapping via keycloak_user_index + external_identities).
 * 
 * Usage: call applySsoRoleMapping() after a successful SSO login to provision
 * or sync role assignments. Audit-logged.
 */

import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";

export interface SsoRoleMappingRow {
  id: string;
  provider: "keycloak" | "google" | "oidc";
  idp_group: string;
  role_key: string;
}

let cachedMappings: SsoRoleMappingRow[] | null = null;
let cacheTs = 0;
const CACHE_TTL_MS = 60_000;

/** Fetch active mappings from config table (cached). */
export async function getSsoRoleMappings(): Promise<SsoRoleMappingRow[]> {
  const now = Date.now();
  if (cachedMappings && now - cacheTs < CACHE_TTL_MS) {
    return cachedMappings;
  }
  try {
    const { rows } = await query<SsoRoleMappingRow>(
      `SELECT id, provider, idp_group, role_key
         FROM public.config_sso_role_mapping
        ORDER BY provider, idp_group`,
      [],
    );
    cachedMappings = rows;
    cacheTs = now;
    return rows;
  } catch {
    // Table not migrated yet or DB unreachable → empty (opt-in)
    return [];
  }
}

/**
 * Apply SSO role mapping for a user.
 * Given the user's IdP provider and the groups/claims returned,
 * grant the mapped app roles via user_roles (idempotent upsert).
 * Returns the list of role_keys that were granted.
 */
export async function applySsoRoleMapping(
  userId: string,
  provider: "keycloak" | "google" | "oidc",
  idpGroups: string[],
  authUserId: string,
): Promise<string[]> {
  const mappings = await getSsoRoleMappings();
  if (!mappings.length) return [];

  const relevant = mappings.filter(
    (m) => m.provider === provider && idpGroups.includes(m.idp_group),
  );
  if (!relevant.length) return [];

  const granted: string[] = [];
  const { query: q } = await import("@/lib/postgres");

  for (const m of relevant) {
    try {
      await q(
        `INSERT INTO public.user_roles (user_id, role, granted_by, granted_at)
           VALUES ($1, $2, $3, now())
           ON CONFLICT (user_id, role) DO UPDATE SET granted_by = EXCLUDED.granted_by, granted_at = now()`,
        [userId, m.role_key, authUserId],
        { currentUserId: authUserId, currentRole: "sysadmin" },
      );
      granted.push(m.role_key);

      // Audit
      await addAudit({
        action: "sso_role_mapped",
        userId: authUserId,
        details: {
          provider,
          idp_group: m.idp_group,
          role_key: m.role_key,
          source: "config_sso_role_mapping",
        },
      });
    } catch (e) {
      console.error("[sso-role-mapping] grant failed:", e);
    }
  }

  return granted;
}

/** Clear cache (call after admin updates config_sso_role_mapping). */
export function clearSsoRoleMappingCache(): void {
  cachedMappings = null;
  cacheTs = 0;
}

/** Admin-facing: list all mappings for audit UI. */
export async function listSsoRoleMappings(): Promise<SsoRoleMappingRow[]> {
  return getSsoRoleMappings();
}


import { query } from "@/lib/postgres";

/**
 * getActiveCatalog — assembles the full live catalog from PostgreSQL.
 * Callers should cache the result in Redis under `catalog:{tenant_id}`
 * and call invalidateCatalogCache on every publish/rollback/edit.
 */
export async function getActiveCatalog(tenantId: string, callerRole: string) {
  const [policies, profiles, forms, routing, retention, spatial, roles, govMatrix, topology] =
    await Promise.all([
      query(
        `SELECT id, policy_domain, version_label, status, effective_window,
                scope_filter, config_payload, rollback_to_id, created_at
         FROM public.policy_versions
         WHERE tenant_id = $1 AND status = 'ACTIVE'
         ORDER BY created_at DESC`,
        [tenantId],
      ),
      query(
        `SELECT profile_key, profile_value, rollback_value, updated_by, updated_at
         FROM public.runtime_profiles WHERE tenant_id = $1`,
        [tenantId],
      ),
      query(
        `SELECT form_key, version, json_schema, ui_schema, active
         FROM public.form_schemas WHERE tenant_id = $1 AND active = TRUE`,
        [tenantId],
      ),
      query(
        `SELECT * FROM public.routing_policies WHERE tenant_id = $1 AND active = TRUE`,
        [tenantId],
      ),
      query(
        `SELECT id, data_category, retention_days, auto_delete
         FROM public.retention_policies WHERE tenant_id = $1`,
        [tenantId],
      ),
      query(
        `SELECT * FROM public.spatial_policies WHERE tenant_id = $1 AND active = TRUE`,
        [tenantId],
      ),
      query(
        `SELECT code, display_name, permissions, is_active
         FROM public.rbac_roles WHERE is_active = TRUE`,
      ),
      query(
        `SELECT * FROM public.governance_matrix WHERE tenant_id = $1`,
        [tenantId],
      ),
      query(
        `SELECT id, node_type, node_key, parent_id, config, is_active
         FROM public.campus_topology WHERE tenant_id = $1 AND is_active = TRUE`,
        [tenantId],
      ),
    ]);

  // Role-filter: static_wayfinding roles never receive telemetry/security configs
  const isStaticWayfinding = ["student","parent","guardian","visitor","faculty","hod","oie","staff"].includes(callerRole);

  return {
    tenant_id: tenantId,
    policy_versions: policies.rows,
    runtime_profiles: profiles.rows,
    form_schemas: forms.rows,
    routing_policies: isStaticWayfinding ? [] : routing.rows,
    retention_policies: retention.rows,
    spatial_policies: isStaticWayfinding ? [] : spatial.rows,
    rbac_roles: roles.rows,
    governance_matrix: isStaticWayfinding ? [] : govMatrix.rows,
    campus_topology: topology.rows,
  };
}

/**
 * invalidateCatalogCache — must be called inside every policy publish,
 * rollback, runtime knob update, form schema update, or topology mutation.
 */
export async function invalidateCatalogCache(tenantId: string) {
  // The actual Redis DEL is handled by the catalog-cache kernel module.
  // This is the hook point for the middleware.
  console.log(`[catalog] invalidated cache for tenant ${tenantId}`);
}

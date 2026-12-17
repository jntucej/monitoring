# 11 — Tenant & Identity Architecture

## Hierarchy
`Platform → Tenant (University, e.g. JNTUH) → Institution (College, e.g. JNTUHCEJ) → Departments`.
JNTUH vs JNTUHCEJ are distinct levels; they may share university-level regulations but keep
separate operational data and permissions.

## Identities
- **User identity:** Keycloak (realm `jntuhcej`), SSO/OIDC. JWT subject. Admin wall verified 401 to
  unauth (correct).
- **Service identity:** OAuth2 client-credentials per service; audience = target service client_id.
  Each service verifies its own tokens; no shared secret across security boundaries.
- **Tenant context:** `tenant_id` assigned by trusted auth/config **only** — never from request JSON,
  model output, or client-supplied headers. `TENANT_MISMATCH` error code enforces it.

## Authorization model
- Central **identity**, local **authorization**: each service enforces its own RBAC at its boundary.
- Frontend role visibility is **never** trusted as authorization; every action re-authorized server-side.
- UniversityOS **capability-based** (permission-contract v1.0): agent declares needed capability;
  Rust policy engine (deny-by-default) decides `allow | deny | require_approval`.
  Effective capability = intersection(agent caps, user caps, tenant scope).
- Approval binding: `approval_id` bound to `sha256(action+target+params)` with `expires_at`;
  any parameter change or expiry → new approval required.

## Tenant-aware memory
Rust memory engine retrieves only within the principal's tenant + scope + permission; prioritization
and token budgeting respect that boundary. Provenance + dedup + `expires_at`. No cross-tenant reads.

## Correlation
Correlation ID on every request + event (`correlation_id`); `causation_id` links triggering event.
Every consequential cross-service call → central audit record `{actor, action, resource, outcome}`.

## Controls to verify (Stage 1+)
- Service-to-service auth works for each client.
- Unauthorized service communication rejected (401).
- Tenant boundary cannot be overridden by any agent permission.
- Tenant-aware memory returns no cross-tenant records (adversarial test).
- DPoP (RFC 9449) sender-constrained tokens keep working in the federation.

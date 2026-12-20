# Identity & Provisioning — SSO, OIDC, RBAC, roles, permissions, provisioning

**Status:** PARTIAL. Full RBAC + provisioning surfaces exist in code, but live SSO is **MOCK/PROTOTYPE — NOT PRODUCTION READY** (AUTH_MODE=mock; no real Google/Keycloak tenant contacted).

## SSO / OIDC providers
- Provider kinds: `google`, `keycloak`, `oidc` (CHECK-constrained in `external_identities`).
  - source: `database/migrations/20271230000007_identity_sso_external_tables.sql`; confidence HIGH.
- SSO storage tables (additive, RLS-guarded): `external_identities`, `sso_providers`, `sso_nonce_store` (PKCE state/code_verifier, short-TTL).
  - source: same migration; confidence HIGH, VERIFIED.
- Google initiate route: `/api/v1/identity/auth/sso/google` builds a real Google Authorization-Code + PKCE URL, gated on a configured+enabled `google` provider.
  - source: `docs/identity/keycloak-institutional-onboarding.md` A1; confidence HIGH.
- OIDC callback: `/api/v1/identity/auth/oidc/callback` does server-side token exchange + ID-token parse; Google branch hardcodes token endpoint + reads `GOOGLE_CLIENT_SECRET`; `verifyIdToken()` decodes without verifying signature/JWKS/issuer (production gap).
  - source: same doc A1; confidence HIGH. Status PARTIAL (hardening missing).
- Keycloak: initiate route exists (`/api/v1/identity/auth/sso/keycloak`) but is a **stub** — no discovery/JWKS, secret still read from Google env var; "a provider kind in the data model only."
  - source: same doc A2; confidence HIGH. Status MOCK/STUB.
- AUTH_MODE: `mock` (kept mock until testing passes; owner sets `live` last).
  - source: `docs/identity/keycloak-config-sheet-owner.md` §B, `identity-plan.md` header; confidence HIGH.

## RBAC — roles (29)
- Canonical registry `src/lib/roles.ts` `ROLES`: operator, admin, sysadmin, supervisor, guardian, parent, hod, student, faculty, staff, worker, visitor, caretaker, deputy_warden, hostel_manager, principal, vice_principal, oie, exam_branch, exam_superintendent, mess_incharge, emo, dean, chief_warden, controller_examinations, addl_controller_academic, addl_controller_results, addl_controller_automation + T0 committees (council, senate, board_of_studies, curricular_advisory, iqac, academic_audit, anti_ragging_committee, grievance_committee, timetable_committee, estate_committee) + legacy hostel.
  - source: `src/lib/roles.ts` ROLES object; confidence HIGH, VERIFIED.
- Capability matrix per role: `RBAC.md` (full 19-role capabilities table, capability.id / label / kind / when-predicate).
  - source: `RBAC.md`; confidence HIGH.
- Roles are DB-checked: `public.users.role` CHECK constraint extended by migration; `config_roles_registry` schema; seed `database/seeds/seed-21-roles.sql`.
  - source: `src/lib/roles.ts` comment; `database/seeds/seed-21-roles.sql`; confidence HIGH.

## Permission model
- Permission engine + `canAct()`: `src/lib/permission-model.ts` (single source, NEVER forks).
- Route guards: `role_route_guard` + `config_roles_registry`; `withAuthorization` (`src/middleware/authorization`), `withApiChain` (`src/lib/api-chain.ts`) runs auth before rate-limit on all authenticated routes.
  - source: `docs/CONTRACT.md`, `docs/PERMISSIONS_ARCHITECTURE.md`, `docs/SECURITY.md`; confidence HIGH.
- Entity scope locks: HOD/parent/faculty pinned to `auth.departmentId` / `guardian_id` / `faculty_assignments`; `entity_scopes` rows.
  - source: `docs/SECURITY.md` §5; confidence HIGH.
- Two-person rule (maker-checker): DEBARRED/SUSPENDED + high-risk grants park in `pending_approvals`; quorum co-sign.
  - source: `docs/SECURITY.md` §5, `database/migrations/20270114000001_new_roles_and_two_person_status.sql`; confidence HIGH.
- Permission admin API: `/api/v1/identity/permissions`, `/api/v1/identity/roles/[id]/permissions`.
  - source: route listing; confidence HIGH.

## Provisioning methods
- CSV import wizard (upload → validate → preview → commit): `/api/v1/identity/provisioning/imports/{validate,preview,commit}` + student import `/api/admin/imports/students/{validate,commit}` backed by `import_batches`/`import_batch_rows` (roll-format rules).
  - source: route listing; `20271225000009_roll_format_rules_and_import_staging.sql`; confidence HIGH.
- Admin-console user create: lands in `provisioned`, pending-approval queue + single/bulk activation.
  - source: `docs/identity/README.md` §1 Provisioning; confidence HIGH.
- Bulk update: `/api/v1/identity/provisioning/bulk-update/{preview,commit}`.
  - source: route listing; confidence HIGH.
- Directory sync (LDAP mock + "honest mock no-op directory sync panel"): `LDAP_ENABLE_MOCK` default; sync preview/commit routes exist but directory authority is not live.
  - source: `.env.example`, `docs/identity/README.md` §1; confidence HIGH that it is a mock/no-op today.
- Directory authority: institutional Postgres (`users`) is the source of truth; `users.unique_id` is the stable Keycloak provisioning key.
  - source: `docs/identity/keycloak-institutional-onboarding.md` A4; confidence HIGH.

## Status labels
- SSO live: **MOCK / PROTOTYPE — NOT PRODUCTION READY** (per the identity task instruction + repo evidence).
- RBAC/permissions: VERIFIED live (DB + engine + middleware).
- Provisioning: CSV + admin console VERIFIED as code; live directory sync is a no-op mock.

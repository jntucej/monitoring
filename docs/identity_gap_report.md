# Identity & Workspace Architecture — Gap Report

## Existing state (verified 2026-12-24)
- `public.users(id, role, ...)` single primary role; `public.user_roles(user_id, role)` junction (multi-role already supported, backfilled from users.role).
- `public.student_details`, `employee_details` attached per user.
- Keycloak SSO via `external_identities` / `keycloak_user_index`; `config_sso_role_mapping` maps IdP groups → app role.
- `/api/me/workspace` resolves a config-driven `WorkspaceContext` from `users.role` + student details + campus occupancy + active passes. Single-role experience only (no 0/1/N switcher logic, no assignment lifecycle, no default preference).
- `/api/me/scope` resolves student organizational scope.
- Role configs in `src/config/roles/*` (one per role). Navigation/capabilities driven by config `when(ctx)`.
- Account lifecycle: users.status (ACTIVE/LOCKED/SUSPENDED/DISABLED/DEPROVISIONED). No assignment-level lifecycle.

## Gaps vs. spec
1. No assignment entity with lifecycle (pending/active/expired/revoked/rejected), validity window, appointing authority, audit.
2. No appointment entity (HOD, Principal, VP, dean, committee chairs) separate from base role.
3. No teaching_assignment entity (course offering → faculty) — teaching is implicit.
4. No organizational_membership (user ↔ dept/unit with scope).
5. No workspace_preference (default workspace) with validation.
6. No central workspace resolver implementing 0/1/N + default fallback.
7. No conditional frontend switcher (always renders role-based UI).
8. No Sysadmin assignment management UI (directory/profile/add/revoke/history).
9. No server-validated workspace switch endpoint.
10. No assignment-level audit trail.

## Migration plan (Phase B)
New tables (additive, replay-safe, RLS gate_app policy):
- `user_assignments(id, user_id, role, scope_type, scope_id, status, valid_from, valid_until, granted_by, granted_at, revoked_by, revoked_at, revoke_reason, approval_ref)`
- `appointments(id, user_id, appointment_type, scope_type, scope_id, status, valid_from, valid_until, appointing_authority, approval_ref, ...)`
- `teaching_assignments(id, user_id, course_offering_id, role_in_course, valid_from, valid_until, status, assigned_by)`
- `organizational_memberships(id, user_id, unit_id, membership_type, status, valid_from, valid_until)`
- `workspace_preferences(user_id PK, preferred_workspace_id, updated_at)`

Backfill: for each users row, insert an active `user_assignments` row from `users.role` (scope = institution, valid_from = created_at, valid_until = null). Also backfill `user_roles` → assignments for multi-role users.

## Sequencing
Phase A (this) → Phase B migrations → Phase C resolver + APIs → Phase D UI/switcher → Phase E admin UI → Phase F authz/tests/docs.
EOF
mkdir -p docs && mv /tmp/identity_gap_report.md docs/identity_gap_report.md 2>/dev/null; mkdir -p /root/oh/docs; cat > /root/oh/docs/identity_gap_report.md <<'EOF'
# Identity & Workspace Architecture — Gap Report

## Existing state (verified 2026-12-24)
- `public.users(id, role, ...)` single primary role; `public.user_roles(user_id, role)` junction (multi-role already supported, backfilled from users.role).
- `public.student_details`, `employee_details` attached per user.
- Keycloak SSO via `external_identities` / `keycloak_user_index`; `config_sso_role_mapping` maps IdP groups → app role.
- `/api/me/workspace` resolves a config-driven `WorkspaceContext` from `users.role` + student details + campus occupancy + active passes. Single-role experience only (no 0/1/N switcher logic, no assignment lifecycle, no default preference).
- `/api/me/scope` resolves student organizational scope.
- Role configs in `src/config/roles/*` (one per role). Navigation/capabilities driven by config `when(ctx)`.
- Account lifecycle: users.status (ACTIVE/LOCKED/SUSPENDED/DISABLED/DEPROVISIONED). No assignment-level lifecycle.

## Gaps vs. spec
1. No assignment entity with lifecycle (pending/active/expired/revoked/rejected), validity window, appointing authority, audit.
2. No appointment entity (HOD, Principal, VP, dean, committee chairs) separate from base role.
3. No teaching_assignment entity (course offering → faculty) — teaching is implicit.
4. No organizational_membership (user ↔ dept/unit with scope).
5. No workspace_preference (default workspace) with validation.
6. No central workspace resolver implementing 0/1/N + default fallback.
7. No conditional frontend switcher (always renders role-based UI).
8. No Sysadmin assignment management UI (directory/profile/add/revoke/history).
9. No server-validated workspace switch endpoint.
10. No assignment-level audit trail.

## Migration plan (Phase B)
New tables (additive, replay-safe, RLS gate_app policy):
- `user_assignments(id, user_id, role, scope_type, scope_id, status, valid_from, valid_until, granted_by, granted_at, revoked_by, revoked_at, revoke_reason, approval_ref)`
- `appointments(id, user_id, appointment_type, scope_type, scope_id, status, valid_from, valid_until, appointing_authority, approval_ref, ...)`
- `teaching_assignments(id, user_id, course_offering_id, role_in_course, valid_from, valid_until, status, assigned_by)`
- `organizational_memberships(id, user_id, unit_id, membership_type, status, valid_from, valid_until)`
- `workspace_preferences(user_id PK, preferred_workspace_id, updated_at)`

Backfill: for each users row, insert an active `user_assignments` row from `users.role` (scope = institution, valid_from = created_at, valid_until = null). Also backfill `user_roles` → assignments for multi-role users.

## Sequencing
Phase A (this) → Phase B migrations → Phase C resolver + APIs → Phase D UI/switcher → Phase E admin UI → Phase F authz/tests/docs.
EOF
echo "written"
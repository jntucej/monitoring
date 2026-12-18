# Administrator — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Operational platform administration for non-server administrators — user management, role delegation, attendance amendments, complaint routing, policy drafting, gates management, emergency lockdown.
- **Responsibilities:** Manage users and roles, assign gate and attendance capabilities, route complaints, draft policies, invoke emergency lockdown.
- **Institutional Position:** Institutional admin (operational, non-server). Reports to none; super=false.
- **Scope of Authority:** Institution-wide (operational). Server-level infra ops are sysadmin's exclusive domain.

## 2. Access and Permissions
- **Authorized modules:** admin_console, sysadmin_console (read-only view allowedRoles admin), person_profile.
- **Restricted modules:** none at operational level; server-level infra ops are denied (sysadmin's).
- **Conditional access:** admin may access /admin/* and /sysadmin (admin|sysadmin allowedRoles).
- **Data visibility:** institution-wide operational surface; RLS enforces row scopes.

## 3. Navigation
- `/admin/overview`, `/admin/users`, `/admin/gates`, `/admin/gates/schedule`, `/admin/gate-device-configuration`, `/admin/attendance`, `/admin/complaints`, `/admin/policy`, `/admin/audit`, `/admin/alerts`, `/admin/analytics/*`, `/admin/lockdown`, `/admin/mess`, `/admin/*` (per admin.yaml ui_routes).

## 4. Dashboard
- Purpose: operational overview (users/gates/alerts/passes KPI cards wired).
- Available information: counts and aggregates of users, gates, alerts, passes.
- Available actions: manage users, gates, attendance, complaints, policy.
- Status indicators: KPI widget states.

## 5. Page-by-Page Instructions
### /admin/users
- Purpose: user management, role reassignment, activation, bulk provisioning.
- Actions: manage users (RBAC.md users.manage).
### /admin/gates
- Purpose: gate management (manage_gates, gates.manage).
### /admin/attendance
- Purpose: amend locked attendance (attendance.amend).
### /admin/complaints
- Purpose: route complaints to owners (complaints.route).
### /admin/policy
- Purpose: draft policy changes; lint-and-dryrun via `/api/principal/policy/lint-and-dryrun`.
### /admin/lockdown
- Purpose: emergency lockdown (principal.emergency.command, two-person quorum).

## 6. Operational Procedures
1. Access /admin (admin role).
2. Manage users via /admin/users — role reassignment, activation, bulk provisioning (CSV import).
3. For high-risk actions requiring quorum, a second approver (sysadmin/dean) is required.

## 7. Notifications and Statuses
- KPI cards, alert overview surfaces, lockdown incident status row.

## 8. Errors and Troubleshooting
- Missing role → 403 at API level even if UI hides the button (server enforcement).

## 9. Role Restrictions
- No server-level infra ops (sysadmin only). No single-person DEBARRED actions (principal quorum).

## 10. Related Roles
- sysadmin, principal, hod, dean.

## 11. Verification Requirements
- Role assignment, gate management, lockdown quorum behavior.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/admin.yaml`, `RBAC.md`, `src/lib/roles.ts` (ADMIN='admin').

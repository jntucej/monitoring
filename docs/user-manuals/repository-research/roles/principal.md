# Principal — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Administrative & academic head of JNTUH CEJ; by JNTUH convention also Chief Warden (hostels) + Chief Superintendent (exams).
- **Responsibilities:** Institutional oversight, approve all approver workflows, lockdown authority, constitute Mess Committee, delegate VP/HOD duties, two-person quorum for high-risk actions.
- **Institutional Position:** Tier 5 institutional approver/executive. Role context: `chief_warden` when acting on hostel matters (JNTUH doc Tier3 control 5).
- **Scope of Authority:** Institution-wide. Single-person DEBARRED denied (needs quorum with dean/sysadmin).

## 2. Access and Permissions
- **Authorized modules:** sysadmin_console (principal|admin allowedRoles), admin_console, exam_console, hostel_console, person_profile.
- **UI routes:** principal command center (/principal, /principal/rebuild prompts), /sysadmin (shared).
- **Security capabilities:** principal.quorum, principal.class.confirm.on_behalf, principal.emergency.command.
- **UX capabilities:** principal.campus.view, principal.approvals.view.

## 3. Navigation
- /principal (command center), /sysadmin (subset), admin console routes.

## 4. Dashboard
- Purpose: institutional oversight, approvals pending, lockdown status, Mess Committee constitution.

## 5. Page-by-Page Instructions
### /principal
- Purpose: command center, rebuild prompts.
### /principal/rebuild
- Purpose: prompts for rebuild actions.
### /sysadmin (shared)
- Purpose: shared visibility for quorum.

## 6. Operational Procedures
1. Login as principal.
2. Emergency lockdown: POST /api/admin/lockdown (scoped or global) → blocked-scan monitor + telemetry audit.
3. Two-person quorum: high-risk action → pending_approvals → needs second approver (sysadmin/dean).
4. Approve hostel leave: POST /api/permissions/approved (stage principal) — completes chain student→deputy_warden→parent→principal.
5. Delegate VP/HOD duties via delegation surface.

## 7. Notifications and Statuses
- Lockdown incident row, approval queue, quorum requests, hostel leave chain completions.

## 8. Errors and Troubleshooting
- Single-person DEBARRED denied — requires quorum.
- Role context `chief_warden` activation path UNVERIFIED (not yet traced to server-authorized revocable flow).

## 9. Role Restrictions
- Cannot act alone on DEBARRED/SUSPENDED actions.
- `chief_warden` is a context, not a separate user.

## 10. Related Roles
- vice_principal (time-bounded delegation), dean (quorum partner), sysadmin (quorum partner), hostel_manager, deputy_warden.

## 11. Verification Requirements
- Emergency lockdown, two-person quorum, hostel leave chain, delegation expiry/revocation.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/principal.yaml`, `docs/roles/principal.md`, `src/lib/roles.ts` (PRINCIPAL='principal'), `RBAC.md`, migration `20270114000001_new_roles_and_two_person_status.sql`.

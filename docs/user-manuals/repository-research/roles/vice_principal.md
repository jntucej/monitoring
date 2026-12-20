# Vice Principal — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Deputy to the Principal; supports governance, approvals, and delegation within the institution.
- **Responsibilities:** Assist principal with quorum, delegate VP/HOD duties, manage time-bounded delegation and expiry/revocation checks.
- **Institutional Position:** Tier 5 institutional role; reports to Principal; may act on behalf of Principal with time-bound delegation.
- **Scope of Authority:** Institution-wide, with delegation authority over administrative actions.

## 2. Access and Permissions
- **Authorized modules:** sysadmin_console, admin_console, exam_console, hostel_console, person_profile.
- **UI routes:** /sysadmin/* (admin roles), /exam_console, /exam_branch, /exam_superintendent, /hostel_console, /principal (shared).
- **Capabilities:** principal.quorum, principal.class.confirm.on_behalf, principal.emergency.command.
- **UI routes:** /principal command center, /sysadmin (principal|admin allowedRoles), /exam_console, /exam_superintendent, /hostel_console.

## 10. Operational Procedures
1. Login as vice_principal.
2. Perform time-bounded delegation of Principal actions with expiry/revocation checks.
3. Participate in quorum (principal + dean/sysadmin) for high-risk actions.
4. Manage delegated responsibilities with expiry timers.

## 11. Notifications and Statuses
- Delegation expiry alerts, quorum request notifications.

## 10. Role Restrictions
- Cannot act alone on DEBARRED/SUSPENDED actions (requires quorum).
- Delegation must respect time limits.

## 10. Related Roles
- Principal (quorum partner), dean, sysadmin (quorum partner), exam_superintendent (exam authority).

## 11. Verification Requirements
- Delegation expiry/revocation checks, quorum enforcement.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/vice_principal.yaml`, `RBAC.md`, `product-delivery-roles/02-matrices/role-permission-matrix.yaml`, `docs/JNTUH_CEJ_ROLE_HIERARCHY.md`, migration `20270114000001_new_roles_and_two_person_status.sql`.
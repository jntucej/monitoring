# Supervisor — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Supervisor — oversees workers, caretakers, mess_incharge; handles escalations from operators, gate staff, and maintenance teams.
- **Responsibilities:** Supervise operational staff, approve leave/maintenance requests, coordinate gate operations, handle escalations.
- **Institutional Position:** Tier 5 operational role; belongs to OPS_ROLES (src/app/(ops)/layout.tsx). Reports to admin/principal.
- **Scope of Authority:** Operations scope; workers, caretakers, mess_incharge.

## 2. Access and Permissions
- **Authorized modules:** ops_mess, hostel_console, person_profile, admin_console.
- **UI routes:** /ops/* (supervisor console), /supervisor/* sub-routes.
- **Capabilities:** supervisor.manage, supervisor.approve, supervisor.escalate.

## 4. Navigation
- /ops/* (supervisor console sub-routes).

## 6. Operational Procedures
1. Login as supervisor.
2. Review worker/caretaker/mess_incharge requests.
3. Approve/reject leave/maintenance requests.
4. Escalate gate/operational issues to admin/principal.

## 7. Notifications and Statuses
- Request approval status, escalation queue.

## 10. Role Restrictions
- Cannot process academic matters or result processing.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/supervisor.yaml`, `RBAC.md`.
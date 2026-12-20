# Caretaker — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Hostel block caretaker — responsible for housekeeping inspection, asset verification against hostel inventory, and maintenance ticket closure for specific blocks.
- **Responsibilities:** Maintain maintenance queue for assigned blocks, close housekeeping tasks, verify assets against hostel inventory.
- **Institutional Position:** Tier 5 operational role; belongs to OPS_ROLES (src/app/(ops)/layout.tsx). Reports to hostel_manager/deputy_warden.
- **Scope of Authority:** Specific blocks assigned.

## 2. Access and Permissions
- **Authorized modules:** ops_mess, hostel_console, person_profile.
- **UI routes:** /ops/* (hostel maintenance console sub-routes).
- **Capabilities (security):** caretaker.ticket.create, caretaker.ticket.assign, caretaker.ticket.close.
- **Capabilities (ux):** caretaker.ticket.view, caretaker.slal.view, caretaker.esc.view, caretaker.evidence.view, caretaker.emergency.view.
- **Workflow:** SLA_HOURS hostel: caretaker 24h (src/app/api/permissions/route.ts).

## 3. Navigation
- /ops/* maintenance console sub-routes.

## 4. Dashboard
- Purpose: maintenance queue view, SLA timers for assigned blocks.

## 5. Page-by-Page Instructions
### /ops/* (maintenance console)
- Purpose: create, assign, close hostel maintenance tickets.
### Hostel block pages
- Purpose: block-level oversight and ticket lifecycle.

## 6. Operational Procedures
1. Login as caretaker (seed: caretaker@college.edu).
2. View assigned hostel blocks and maintenance queue.
3. Create ticket: caretaker.ticket.create (maintenance ticket).
4. Assign ticket: caretaker.ticket.assign → assign to crew.
5. Close ticket: caretaker.ticket.close after verification.
6. View evidence: caretaker.evidence.view → CCTV / asset refs.

## 7. Notifications and Statuses
- Ticket creation, assignment, closure SLA timers.

## 8. Errors and Troubleshooting
- Ticket assignment failures → verify block scope.

## 9. Role Restrictions
- SLA 24h for hostel blocks only.
- Cannot process academic matters (faculty domain).

## 10. Related Roles
- hostel_manager, deputy_warden (oversees caretaker), ops_mess.

## 11. Verification Requirements
- Ticket lifecycle flow (create/assign/close), SLA timer enforcement.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/caretaker.yaml`, `RBAC.md`, `docs/roles/caretaker.md`.
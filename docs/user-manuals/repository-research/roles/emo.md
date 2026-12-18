# EMO (Estate Maintenance Officer) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Estate maintenance officer; handles estate property upkeep, asset verification, and maintenance tickets for estates.
- **Responsibilities:** Property inspection, asset verification against inventory, ticket creation/assignment/closure for maintenance.
- **Institutional Position:** Tier 5 hostel block caretaker equivalent (EMO). Reports to Ops/Hostel management.
- **Scope of Authority:** Estate/maintenance domain.

## 2. Access and Permissions
- **Authorized modules:** emo_console, ops_mess, person_profile.
- **UI routes:** /emo/* (estate maintenance console).
- **Capabilities:** emo.ticket.create, emo.ticket.assign, emo.ticket.close, evidence view.
- **Workflow stages:** SLA_HOURS hostel: caretaker 24h → similar for emo.

## 10. Operational Procedures
1. Login as emo.
2. View assigned estate blocks and maintenance queue.
3. Create ticket: emo.ticket.create.
4. Assign ticket to crew.
5. Close ticket after verification.
6. View evidence via emo.evidence.view.

## 11. Notifications and Statuses
- Ticket lifecycle, SLA timers.

## 12. Role Restrictions
- Cannot process academic matters or result processing.

## 10. Related Roles
- caretaker (hostel), mess_incharge, worker (maintenance).

## 11. Verification Requirements
- Ticket lifecycle flow, SLA enforcement.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/emo.yaml`, `RBAC.md`, `docs/roles/emo.md`.

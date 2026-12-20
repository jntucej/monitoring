# Timetable Committee (T0 Committee) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Timetable Committee — T0 statutory advisory committee for timetable management; wired for grant/revoke + governance quorum; no dedicated console UI.
- **Responsibilities:** Grant/revoke timetable_committee role(s), oversee academic timetable planning and conflicts.
- **Institutional Position:** Tier 0 statutory / advisory committee. PARTIAL status.
- **Scope of Authority:** Timetable governance only.

## 2. Access and Permissions
- **Authorized modules:** admin console surfaces.
- **UI routes:** None dedicated.
- **Capabilities:** none listed; governance_matrix governs quorum + escalation.
- **Denied:** none explicitly.

## 3. Navigation
- /admin/governance (governance surface).

## 10. Operational Procedures
1. Login as admin.
2. Access governance_matrix surfaces via /admin/.
3. Grant/revoke timetable_committee role(s).
4. Review timetable conflicts per committee mandate.

## 11. Notifications and Statuses
- Timetable governance decisions, role grant/revoke events.

## 12. Role Restrictions
- No dedicated console; role management via admin + governance surfaces only.

## 11. Verification Requirements
- Governance_matrix quorum enforcement, role grant/revoke logs.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/timetable_committee.yaml`, `docs/user-manuals/IMPLEMENTATION-GAPS.md` §1 (T0 committees no console), `_index.yaml`.

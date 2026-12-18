# Board of Studies (T0 Committee) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** T0 statutory advisory committee representing the Board of Studies; wired for grant/revoke + governance quorum; no dedicated console UI.
- **Responsibilities:** Grant/revoke board-of-studies roles per governance_matrix, uphold academic standards, coordinate with student affairs.
- **Institutional Position:** Tier 0 statutory / advisory committee. PARTIAL status: wired for grant/revoke and governance quorum; no dedicated console.
- **Scope of Authority:** Board of studies governance only.

## 2. Access and Permissions
- **Authorized modules:** admin console surfaces for role management.
- **UI routes:** None dedicated (`console: NONE`).
- **Capabilities:** none listed; governance_matrix governs quorum + escalation.
- **Denied:** none explicitly.

## 3. Navigation
- /admin/governance (governance surface).

## 10. Operational Procedures
1. Login as admin.
2. Access governance_matrix surfaces via /admin/.
3. Grant/revoke board_of_studies role(s).
4. Escalate to higher authority if needed.

## 11. Notifications and Statuses
- Governance decisions, role grant/revoke events.

## 12. Role Restrictions
- No dedicated console; role management via admin + governance matrix.

## 11. Verification Requirements
- Governance_matrix quorum enforcement, role grant/revoke logs.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/board_of_studies.yaml`, `docs/user-manuals/IMPLEMENTATION-GAPS.md` §1 (T0 committees no console), `_index.yaml`.

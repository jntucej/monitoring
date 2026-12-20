# Senate (T0 Committee) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Senate — T0 statutory advisory committee representing the highest academic body; wired for grant/revoke + governance quorum; no dedicated console UI.
- **Responsibilities:** Grant/revoke senate role(s) per governance_matrix, academic policy oversight, university-level academic governance.
- **Institutional Position:** Tier 0 statutory / advisory committee. PARTIAL status.
- **Scope of Authority:** Academic senate governance only.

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
3. Grant/revoke senate role(s).
4. Escalate academic policy matters per governance matrix.

## 11. Notifications and Statuses
- Senate governance decisions, role grant/revoke events.

## 12. Role Restrictions
- No dedicated console; role management via admin + governance surfaces only.

## 11. Verification Requirements
- Governance_matrix quorum enforcement, role grant/revoke logs.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/senate.yaml`, `docs/user-manuals/IMPLEMENTATION-GAPS.md` §1 (T0 committees no console), `_index.yaml`.

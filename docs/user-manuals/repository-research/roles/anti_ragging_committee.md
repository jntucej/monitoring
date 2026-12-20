# Anti-Ragging Committee (T0 Committee) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Statutory T0 committee for anti-ragging compliance; wired for grant/revoke + governance quorum; no dedicated console UI.
- **Responsibilities:** Oversee anti-ragging compliance, receive/review complaints, enforce anti-ragging policies, recommend disciplinary actions per statutory requirements.
- **Institutional Position:** Tier 0 statutory / advisory committee. Partially wired (grant/revoke works, no dedicated console).
- **Scope of Authority:** Anti-ragging compliance governance only.

## 2. Access and Permissions
- **Authorized modules:** admin console surfaces for grant/revoke.
- **UI routes:** None dedicated (`console: NONE` in `01-roles/anti_ragging_committee.yaml`); governance surfaces via admin.
- **Capabilities:** none listed (capability ids empty); governance_matrix governs quorum + escalation.
- **Denied:** none explicitly; no UI surface.

## 3. Navigation
- /admin/governance (governance surface; mentioned in IMPLEMENTATION-GAPS.md).

## 10. Operational Procedures
1. Login as admin.
2. Access governance_matrix surfaces (via /admin/).
3. Grant/revoke anti-ragging committee roles per governance_matrix quorum rules.
4. Review/recommend disciplinary actions per statutory guidelines.

## 11. Notifications and Statuses
- Anti-ragging compliance decisions, complaint review events.

## 12. Role Restrictions
- No dedicated console; role management only via admin + governance surfaces.

## 11. Verification Requirements
- Governance_matrix quorum enforcement, role grant/revoke logs, complaint review records.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/anti_ragging_committee.yaml`, `docs/user-manuals/IMPLEMENTATION-GAPS.md` §1 (T0 committees no console), governance_matrix.

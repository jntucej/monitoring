# Council (T0 Committee) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Representative of the 10 statutory/advisory T0 committees (academic_audit, anti_ragging_committee, board_of_studies, curricular_advisory, emo, grievance_committee, iqac, senate, timetable_committee, anti_ragging_committee). Has governance/grant/revoke surface but no dedicated console UI.
- **Responsibilities:** Grant/revoke committee roles per governance_matrix; two-person quorum + escalation ladders (per governance_matrix); no dedicated console; members act only through admin role management + governance surfaces.
- **Institutional Position:** Tier 0 statutory / advisory committee. Partially wired (grant/revoke works, no console).
- **Scope of Authority:** Governance surface only.

## 2. Access and Permissions
- **Authorized modules:** admin console surfaces for role grant/revoke.
- **UI routes:** None dedicated (`console: NONE` in `01-roles/council.yaml`); governance surfaces via admin + governance_matrix.
- **Capabilities:** none listed (capability ids empty); governance_matrix governs quorum + escalation.
- **Denied:** none explicitly; no UI surface.

## 3. Navigation
- /admin/governance (governance surface; mentioned in IMPLEMENTATION-GAPS.md).

## 10. Operational Procedures
1. Login as admin.
2. Access governance_matrix surfaces (via /admin/).
3. Grant/revoke committee roles per governance_matrix quorum rules.
4. Escalation ladders per committee governance rules.

## 11. Notifications and Statuses
- Governance decisions, role grant/revoke events.

## 12. Role Restrictions
- No dedicated console; role management only via admin + governance surfaces.

## 11. Verification Requirements
- Governance_matrix quorum enforcement, role grant/revoke logs.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/council.yaml`, `docs/user-manuals/IMPLEMENTATION-GAPS.md` §1 (T0 committees no console), `01-roles/_index.yaml`, governance_matrix.

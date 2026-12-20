# Dean — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Associate Dean (Academics) or Student Affairs Dean. NBA/NAAC coordination, curriculum files, inter-departmental academic correspondence; Student Affairs: student welfare, hostel-student interface, discipline oversight.
- **Responsibilities:** Academic governance, two-person DEBARRED approval, student welfare coordination, NBA/NAAC file ownership.
- **Institutional Position:** Tier 3 institutional approver (academic). Reports to Principal; works with HOD for DEBARRED decisions.
- **Scope of Authority:** Institution-wide academic + welfare. Denied: mark entry / result processing (exam branch).

## 2. Access and Permissions
- **Authorized modules:** person_profile.
- **UI routes:** /admin/academic-overview likely (admin console); /principal (shared). No dedicated console UI per docs/roles/dean.md — enforced at API boundary.
- **Capabilities:** academic governance; two-person DEBARRED/SUSPENDED approval via /api/academic-status/pending.
- **Denied:** mark entry / result processing.

## 3. Navigation
- /api/academic-status/pending (pending debarment queue) — admin_console surface.
- No dedicated UI page; capability reference from documentation.

## 4. Dashboard
- Purpose: pending debarment review queue, NBA/NAAC file status, two-person approval requests.

## 5. Page-by-Page Instructions
### /api/academic-status/pending (POST /api/admin/academic-status/pending review)
- Purpose: review /api/academic-status/pending queue → approve/reject DEBARRED flagged by HOD.
- Result: blocks exam eligibility + gate access when approved.
- Evidence: docs/JNTUH_CEJ_ROLE_HIERARCHY.md "two-person DEBARRED/SUSPENDED shipped" + control 6.

## 6. Operational Procedures
1. Login as dean.
2. Access /api/academic-status/pending queue via admin console.
3. Review each flagged DEBARRED case; approve or reject.
4. Approval blocks exam eligibility + gate access.
5. Rejection leaves eligibility unchanged.

## 7. Notifications and Statuses
- Debarment approval/rejection status, pending queue count.

## 8. Errors and Troubleshooting
- Two-person rule: requires HOD + Dean/Principal participation.

## 9. Role Restrictions
- Cannot process marks/results directly (exam branch domain).
- DEBARRED approval requires two-person quorum.

## 10. Related Roles
- Principal (quorum partner), HOD (flags DEBARRED), api-status-pending endpoint.

## 11. Verification Requirements
- Debarment approval flow, two-person quorum enforcement, pending queue processing.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/dean.yaml`, `RBAC.md`, `docs/JNTUH_CEJ_ROLE_HIERARCHY.md`, `20270114000001_new_roles_and_two_person_status.sql`.

# Additional Controller (Result Processing) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Handles result processing: aggregation, publishing, release, and audit trails for exam results. `addl_controller_results` is the authoritative role for result approval; `principal` requires two-person quorum with `dean`/`sysadmin` for DEBARRED/SUSPENDED actions.
- **Responsibilities:** Result aggregation, publishing, release, audit trail generation, handling DEBARRED/SUSPENDED flags.
- **Institutional Position:** Tier 4 exam authority (result processing).
- **Scope of Authority:** Result processing for institution-wide exams.

## 2. Access and Permissions
- **Authorized modules:** exam_console.
- **UI routes:** /api/admin/academic-status/pending, /exam_branch/oie-handoff, result approval surfaces.
- **Capabilities:** result aggregation, result publishing, DEBARRED/SUSPENDED handling, audit trail generation.
- **Denied:** mark entry (faculty domain).

## 10. Operational Procedures
1. Login as addl_controller_results.
2. Access pending result approval queue.
3. Approve/reject results (including DEBARRED flag checks).
4. Generate audit trail / release results to student portals.
5. Enforce two-person quorum for principal actions (requires Dean or Sysadmin).

## 11. Notifications and Statuses
- Result approval status, DEBARRED flag outcomes, audit trail generation.

## 12. Role Restrictions
- Cannot process marks (faculty domain); DEBARRED approval requires two-person quorum.

## 10. Related Roles
- principal (quorum partner), dean, sysadin (quorum partner), addl_controller_academic, OIE.

## 11. Verification Requirements
- Result approval flow, DEBARRED handling, audit trail completion.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/addl_controller_results.yaml`, `RBAC.md`, `20261206000000_rls_and_policies_for_predictions.sql`, `20270114000001_new_roles_and_two_person_status.sql`.
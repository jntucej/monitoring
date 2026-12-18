# Additional Controller (Academic) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Exam branch coordination for academic items; handles late mark corrections routed from faculty, exam records for academic components.
- **Responsibilities:** Receive late corrections from faculty (after exam-branch deadline), process academic exam records, assist OIE with exam stage data.
- **Institutional Position:** Tier 4 exam authority (academic). exam_branch user re-pointed here in seed.
- **Scope of Authority:** Academic exam records; late correction routing via STAGES_BY_ROLE (exam_branch → addl_controller_academic).

## 2. Access and Permissions
- **Authorized modules:** exam_console.
- **UI routes:** /exam-branch/*, /academic-status/pending, addl_controller_academic surfaces.
- **Capabilities:** academic exam coordination, late-mark correction acceptance.

## 10. Operational Procedures
1. Login as addl_controller_academic.
2. Receive late-mark corrections routed from faculty via /api/permissions/route.ts (STAGES_BY_ROLE faculty → ['addl_controller_academic']).
3. Approve/reject late corrections → mark amendment recorded.
4. Hand off completed exam stages to OIE / addl_controller_results.

## 11. Notifications and Statuses
- Late correction queue status, exam stage forwarding status.

## 12. Role Restrictions
- Cannot sign off results; result processing is addl_controller_results domain.

## 10. Related Roles
- faculty (late corrections), addl_controller_results (result processing), OIE (approvals).

## 11. Verification Requirements
- Late correction routing, exam stage handoff.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/addl_controller_academic.yaml`, `src/app/api/permissions/route.ts` (STAGES_BY_ROLE).

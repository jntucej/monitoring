# OIE (Officer In Charge of Examinations) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Officer In Charge of Examinations; responsible for exam management, dispute resolution, publishing, and separation-of-duties between marks entry and result processing.
- **Responsibilities:** Exam stage management, SoD (marks vs result split), exam dispute workflows, result publishing.
- **Institutional Position:** Tier 4 exam authority; reports to Principal; operates under exam_branch and addl_controller_results.
- **Scope of Authority:** Institution-wide exam scope; SoD enforced via RBAC.md.

## 2. Access and Permissions
- **Authorized modules:** exam_console, exam_branch, addl_controller_results, exam_superintendent, person_profile.
- **UI routes:** /exam_branch, /exam_superintendent, /exam_console (exam stage + SoD).
- **Capabilities:** exam.manage, exam.dispute, exam.publish, SoD enforcement marks vs result split.
- **Denied:** blind result processing without SoD checks.

## 10. Operational Procedures
1. Login as OIE.
2. Manage exam stages via /exam_console.
3. Handle disputes via /exam_branch dispute workflow.
4. Publish results via /exam_superintendent after SoD validation.
5. Enforce marks-vs-result split per RBAC.md.

## 11. Notifications and Statuses
- Exam stage transitions, dispute resolutions, publish status.

## 12. Errors and Troubleshooting
- SoD violation when processing results without proper approval.

## 10. Role Restrictions
- Cannot bypass SoD; marks-entry and result-processing must be separate.

## 10. Related Roles
- exam_branch, exam_superintendent, addl_controller_results, controller_examinations, Principal.

## 11. Verification Requirements
- SoD enforcement, dispute workflow completion, publish authorization.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/oie.yaml`, `RBAC.md`, `20261012000000_rls_and_policies_for_predictions.sql`, `product-delivery-roles/02-matrices/role-permission-matrix.yaml`, migration `20261011000002_sentinel_gate_and_trigger_fix.sql`.
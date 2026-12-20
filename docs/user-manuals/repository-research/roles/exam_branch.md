# Exam Branch (legacy) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Legacy exam-branch coordination role; the lone exam_branch user was re-pointed to addl_controller_academic in the seed; 3 desk shell accounts created DISABLED.
- **Responsibilities:** Exam logistics (records, calendar, hierarchy, docs, verification, reports, spatial-map) plus OIE approval-requests and OIE handoff coordination via the /exam-branch console.
- **Institutional Position:** Tier 4 exam branch (legacy). workflow_stages: exam_branch = ['exam_branch', 'exam_branch_forwarded', 'oie'].
- **Scope of Authority:** Examination branch scope; separation-of-duties enforced (marks entry / result processing / sign-off / automation are distinct roles).

## 2. Access and Permissions
- **Authorized modules:** exam_console.
- **UI routes:** /exam-branch/* (13 pages: home, records, calendar, hierarchy, docs, verification, oie-approval-requests, oie-handoff, spatial-map, reports, profile, discrepancies). AuthGuard exam_branch|principal|admin|sysadmin.
- **Capabilities:** exam logistics + OIE approval/handoff (enforced via withAuthorization).
- **Denied:** separation-of-duties (marks entry / result processing / sign-off / automation distinct).

## 10. Operational Procedures
1. Login as exam_branch.
2. Use /exam-branch/* pages for logistics.
3. /exam-branch/oie-approval-requests → OIE approval queue.
4. /exam-branch/oie-handoff → OIE handoff.

## 11. Notifications and Statuses
- Exam records, calendar entries, discrepancy reports.

## 12. Role Restrictions
- Separate desk accounts disabled; marks entry / result processing not under this role.

## 10. Related Roles
- OIE, addl_controller_academic, addl_controller_results, exam_superintendent.

## 11. Verification Requirements
- /exam-branch/* console navigation (13 pages).

## 11. Technical Evidence
- `product-delivery-roles/01-roles/exam_branch.yaml`, `src/app/exam-branch/*`, `docs/roles/_overview.md` Tier4.
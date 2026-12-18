# API Capability Matrix

Maps role → the API surfaces they can reach, and whether that access is
**authoritative** (enforced server-side) or **advisory** (UI-hidden only).
Read-only; generated from `src/app/api/…` route guards
(`withAuthorization`/`withAdminMutation`), `src/middleware/authorization.ts`,
and RLS. No live calls were made.

## Conventions
- **Enforced:** the endpoint checks `requiredRole`/`requiredPermission` and/or
  RLS; a wrong-role call returns 403 even if the UI hides the button.
- **Advisory:** the endpoint is gated only by client-side nav; the server
  check is the same `withAuthorization` but the UI is the first line.
- **SoD:** separation-of-duty / two-person quorum constraints applied.

## Role → key API surfaces
| Role | Representative enforced endpoints | Enforcement point | Notes |
|---|---|---|---|
| student | `/api/permissions` (pass/leave requests), `/api/attendance`, marks/fees/mess reads | `withAuthorization(requiredPermission)` + RLS own-record | view-only except own requests |
| guardian / parent | `/api/permissions` (on-behalf), `/api/parent/leave/acknowledge` | `student_user_id` must be own child else `NOT_YOUR_CHILD` 403 | family-scope via `guardian_id` |
| visitor | `/api/…` check-in for own visit | visit-scope | own pass only |
| faculty | class confirm/review/roll, mark amend, swap | `faculty_assignments` scope | assigned courses only |
| hod | dept-scoped confirm/approve | `auth.departmentId` lock + `entity_scopes` | two-person for DEBARRED/SUSPENDED |
| dean | two-person approval, welfare | institution academic | DEBARRED needs quorum |
| oie | exam manage/dispute/publish | exam stage + SoD | marks vs result split |
| vice_principal | act-for-principal delegation | time-bounded delegation, expiry+revocation checked per request | see DECISIONS-REQUIRED #3 |
| principal | emergency command, two-person quorum approvals, delegation | institution; `chief_warden` context audited separately | — |
| admin | `/api/admin/users/[id]/roles` (grant/revoke, `ALL_ROLES`), gates/classes/attendance/complaints/policy | `withAdminMutation` + `PRIVILEGED_ROLES` check | not unbounded: audit-gated |
| sysadmin | RBAC/policy publish, outbox, retention, drift resolve | `SUPER_ADMIN_ROLES` + independent review | governance |
| operator | gate scan/exception/CCTV | assigned gate/shift; kiosk PIN (`KIOSK_SESSION_REQUIRE_PIN`) | — |
| supervisor / deputy_warden / hostel_manager / mess_incharge / caretaker / staff / worker / emo / visitor | assigned-area ops | RLS + area scope | — |
| exam_branch / exam_superintendent / controller_examinations / 3 addl_controller_* | exam-subsystem APIs | exam stage + SoD; **no dedicated console** | API-only |
| T0 committees (10) | `/api/admin/users/[id]/roles` grant/revoke + `governance_matrix` quorum | registered; **no committee console, no committee action endpoints yet** | additive — no existing surface becomes more permissive |
| hostel (legacy) | none (inert re-export of hostel_manager) | no code reads `ROLES.HOSTEL` | adds no privilege |
| learner | learning-dashboard reads (view-only caps) | `withAuthorization`; caps are UX-kind (fail-open) | no academic write |
| warden | none — REMOVED | `users_role_check` excludes it; 0 holders | hard block |

## Separation-of-duty (where the institution has ruled)
- marks entry vs result processing/approval (faculty vs addl_controller_results)
- request creation vs approval
- visitor-pass issuance vs gate verification/check-in
- role-assignment vs self-approval (admin grants, but sysadmin independent review)
- system-config change vs independent review (governance_matrix `step_up_quorum`)

## Not verified live
No endpoint was called in this phase. The matrix reflects route-guard +
middleware + RLS **code** evidence only. Phase 2 (
`verification/PHASE-2-VERIFICATION-PLAN.md`) performs the live negative
authorization tests (IDOR, cross-scope, expired delegation).

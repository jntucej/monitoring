# Phase 2 — Role Dashboard Matrix

Source of truth: `src/server/policy/routes.ts` (`ALL_ROLES` = 26 roles, `getDefaultRouteForRole`), `src/middleware.ts` (`HOME_DEFAULT_ROUTE`), role shell layouts, route inventory, actual page files on disk.

---

## Discovered roles (26)

| # | Role | Dashboard route | Dashboard component | Layout shell | Entry route | Navigation source | AuthGuard allowedRoles |
|---|------|-----------------|---------------------|--------------|-------------|-------------------|------------------------|
| 1 | admin | `/admin/overview` | `/(admin)/admin/overview/page.tsx` | `AdminShell` (no-op wrapper) | `/admin` | none (AdminShell renders children only) | none |
| 2 | sysadmin | `/sysadmin` | `/(sysadmin)/sysadmin/page.tsx` | `SysAdminShell` | `/sysadmin` | none | none |
| 3 | supervisor | `/supervisor` | `/(supervisor)/supervisor/page.tsx` | `SupervisorShell` | `/supervisor` | none | supervisor, principal, admin, sysadmin |
| 4 | operator | `/operator` | `/(operator)/operator/page.tsx` | `OperatorShell` + drawer | `/operator` | `OPERATOR_NAV_GROUPS` + bottom nav | operator, worker |
| 5 | worker | `/worker` | `/(operator)/worker/page.tsx` | `worker/_shell` | `/worker` | — | operator, worker (via OperatorShell) |
| 6 | student | `/student/dashboard` | `/(student)/student/dashboard/page.tsx` | `RoleResponsiveShell` + `RoleSidebar` | `/student` | `STUDENT_NAV` + `STUDENT_MOBILE_TABS` | student, admin, sysadmin |
| 7 | faculty | `/faculty` | `/app/faculty/page.tsx` | `faculty/layout.tsx` | `/faculty` | — | — |
| 8 | hod | `/hod/dashboard` | `/(approver)/hod/dashboard/page.tsx` | `HodDesktopShell` + `HodSidebar` | `/hod` | `HOD_NAV` | — |
| 9 | principal | `/principal/approvals` | `/(approver)/principal/approvals/page.tsx` | `PrincipalDesktopShell` | `/principal` | — | — |
| 10 | vice_principal | `/vice-principal` | `/(approver)/vice-principal/page.tsx` | `VPDesktopShell` | `/vice-principal` | — | — |
| 11 | exam_branch | `/exam-branch` | `/exam-branch/page.tsx` | `exam-branch/_shell` | `/exam-branch` | — | — |
| 12 | exam_superintendent | `/exam/superintendent` | `/exam/superintendent/page.tsx` | `exam/superintendent/_shell` | `/exam/superintendent` | — | — |
| 13 | oie | `/oie` | `/(approver)/oie/page.tsx` | `oie/_shell` | `/oie` | — | — |
| 14 | mess_incharge | `/mess` | `/(mess)/mess/page.tsx` | `(mess)/mess/_shell` | `/mess` | — | — |
| 15 | hostel_manager | `/hostel-manager` | `/(approver)/hostel-manager/page.tsx` | `hostel-manager/_shell` | `/hostel-manager` | — | — |
| 16 | deputy_warden | `/deputy-warden/home` | `/(approver)/deputy-warden/home/page.tsx` | `deputy-warden/_shell` | `/deputy-warden` | — | — |
| 17 | caretaker | `/hostel/permissions` | `/(approver)/caretaker/page.tsx` | `caretaker/_shell` | `/caretaker` | — | — |
| 18 | guardian | `/guardian` | `/(approver)/guardian/page.tsx` | `guardian/_shell` | `/guardian` | — | — |
| 19 | parent | `/guardian` | `/(approver)/guardian/page.tsx` | `guardian/_shell` | `/guardian` | — | — |
| 20 | staff | `/staff` | `/(approver)/staff/page.tsx` | `staff/_shell` | `/staff` | — | — |
| 21 | visitor | `/visitor` | `/visitor/page.tsx` | `visitor/_shell` | `/visitor` | — | — |
| 22 | person | `/person` | `/(person)/person/page.tsx` | `person/layout.tsx` | `/person` | — | — |
| 23 | family | `/family` | `/(family)/family/page.tsx` | `family/layout.tsx` | `/family` | — | — |
| 24 | emo | `/emo` | `/(approver)/emo/page.tsx` | `emo/_shell` | `/emo` | — | — |
| 25 | dean | `/admin/overview` | (admin overview) | `AdminShell` | `/admin` | — | — |
| 26 | chief_warden | `/principal/approvals` | (principal approvals) | `PrincipalDesktopShell` | `/principal` | — | — |
| 27 | controller_examinations | `/oie` | `/(approver)/oie/page.tsx` | `oie/_shell` | `/oie` | — | — |

Note: `ALL_ROLES` lists 26 entries but the table above enumerates 27 because `warden` (legacy, folded to principal) and `hostel` (alias of hostel_manager) appear in `getDefaultRouteForRole` but not `ALL_ROLES`, while `subject_faculty` aliases faculty. The canonical 26 from `ALL_ROLES` are: admin, sysadmin, operator, supervisor, principal, faculty, staff, worker, visitor, student, parent, guardian, hod, vice_principal, exam_branch, oie, hostel_manager, deputy_warden, caretaker, exam_superintendent, mess_incharge, emo, dean, chief_warden, controller_examinations, addl_controller_academic, addl_controller_results, addl_controller_automation, hostel, warden, subject_faculty (30 route-mapped roles total incl. aliases).

---

## Per-role details

### admin
- **Dashboard:** `/admin/overview` (KPI cards: users/gates/alerts/passes).
- **Accessible pages:** ~60+ `/(admin)/admin/*` routes + `/(admin)/identity/*` (~20).
- **Default landing:** `/admin/overview`.
- **Restricted:** none documented; admin shell has no AuthGuard.
- **Shared features usable:** notifications, settings, profile, support, announcements.
- **Navigation:** AdminShell is a no-op — no dedicated sidebar; navigation is not visibly structured (gap).

### sysadmin
- **Dashboard:** `/sysadmin` (Sentinel dashboard, mock data).
- **Accessible pages:** ~90 `/(sysadmin)/sysadmin/*` routes.
- **Default landing:** `getDefaultRouteForRole("sysadmin")` → `/admin` (lands on `/admin/overview`) — **cross-role redirect to admin dashboard, not own dashboard** (gap: Phase 8 violation).
- **Navigation:** SysAdminShell — inspect for sidebar.

### supervisor
- **Dashboard:** `/supervisor`.
- **Accessible pages:** gates activity/live/wall, response incidents/escalations/exceptions, shift, team, hierarchy, reports, profile, security.
- **Default landing:** `/supervisor`.
- **AuthGuard:** supervisor, principal, admin, sysadmin.

### operator
- **Dashboard:** `/operator` (Gate Desk; "one tap to YOUR gate" hero).
- **Accessible pages:** gate-records, stats, transactions, exceptions, announcements, hierarchy, lookup, manual-entry, pass-verification, notifications, profile, password, kiosk-pin, mode, gate/[gateId].
- **Mobile bottom nav:** Desk, Manual, Records, Lookup (+More).
- **AuthGuard:** operator, worker.
- **Gate picker:** if no gate assigned → GatePickerScreen.

### worker
- **Dashboard:** `/worker`.
- **Accessible pages:** history, profile, shifts, work-orders.
- **Shell:** rendered inside OperatorShell (`role === "worker"` returns children only — no rail).

### student
- **Dashboard:** `/student/dashboard` (KPI strip + campus pulse; six widget panels).
- **Accessible pages:** 40+ `/(student)/student/*` routes across Home, Academics, Hostel & Mess, Fees & Aid, Authority Bridge, Map & Services, Account & ID.
- **Default landing:** `/student`.
- **AuthGuard:** student, admin, sysadmin.
- **Navigation:** `STUDENT_NAV` manifest with `when(ctx)` predicates (hosteller/day-scholar gating).

### faculty
- **Dashboard:** `/faculty`.
- **Accessible pages:** attendance, assignments, bridge, evaluations, imports, internal-exams, marks, materials, mentees, notifications, periods, profile, schedule, spatial-map, timetable.
- **Shell:** `faculty/layout.tsx`.

### hod
- **Dashboard:** `/hod/dashboard` (HOD OS Dashboard).
- **Accessible pages:** dashboard, home, approvals/*, classes/*, faculty/*, students, contents, pulse, attendance, freeze-status, class-reviews, exam-review, flexible-class, records, reports, profile, hierarchy.
- **Shell:** `HodDesktopShell` + `HodSidebar` + `HOD_NAV`.

### principal
- **Dashboard:** `/principal/approvals`.
- **Accessible pages:** approvals/*, attention, cases, circulars, decisions, emergency, escalations, examinations, governance/*, hierarchy, home, operations/*, os/*, passes, people/*, profile.
- **Shell:** `PrincipalDesktopShell`.

### vice_principal
- **Dashboard:** `/vice-principal`.
- **Accessible pages:** academics/*, analytics, approvals/*, attendance-exceptions, decision-history, delegated-responsibilities, department-performance, escalated-requests, examinations, hierarchy, history/*, home, hostel-security-summaries, pending-approvals, profile.
- **Shell:** `VPDesktopShell`.

### exam_branch
- **Dashboard:** `/exam-branch`.
- **Accessible pages:** calendar, discrepancies, docs, hierarchy, home, oie-approval-requests, oie-handoff, profile, records, reports, verification.
- **Shell:** `exam-branch/_shell`.

### exam_superintendent
- **Dashboard:** `/exam/superintendent`.
- **Accessible pages:** home, incidents, reports, schedule.
- **Shell:** `exam/superintendent/_shell`.

### oie
- **Dashboard:** `/oie`.
- **Accessible pages:** access-exceptions, bridge, candidate-attendance, decision-history, exam-branch-coordination, exam-ops, examination-day-access, examination-reports, hierarchy, profile, queue/*, records, regulations.
- **Shell:** `oie/_shell`.

### mess_incharge
- **Dashboard:** `/mess`.
- **Accessible pages:** consumption-reports, daily-meal-counts, inventory-stock, live, meal-attendance, menu-management, mess-issues, operational-requests, polls, profile, reviews, scan*, special-events, special, verify-token.
- **Shell:** `(mess)/mess/_shell`.

### hostel_manager
- **Dashboard:** `/hostel-manager`.
- **Accessible pages:** allocation, complaints/*, hierarchy, home, housekeeping-tasks, maintenance, profile, residents, resource-management, rooms.
- **Shell:** `hostel-manager/_shell`.

### deputy_warden
- **Dashboard:** `/deputy-warden/home`.
- **Accessible pages:** complaints/*, curfew-oversight, curfew, daily-overview, decision-history, delegated-approvals, gate-movement, hierarchy, incident-reporting, leave-requests, profile, shift-handover.
- **Shell:** `deputy-warden/_shell`.

### caretaker
- **Dashboard:** `/hostel/permissions`.
- **Accessible pages:** complaints/*, home, maintenance, mess, profile, workers.
- **Shell:** `caretaker/_shell`.

### guardian / parent
- **Dashboard:** `/guardian`.
- **Accessible pages:** child-attendance, child-movement, child-requests, child-status, child, contact-info, movement-info, notifications, pass-leave-submission, passes, profile, request-status, settings, visit-schedule.
- **Shell:** `guardian/_shell`.

### staff
- **Dashboard:** `/staff`.
- **Accessible pages:** assigned-tasks, circulars, duties, history, leaves, my-day, my-profile, notifications, profile, request-status, requests.
- **Shell:** `staff/_shell`.

### visitor
- **Dashboard:** `/visitor`.
- **Accessible pages:** approval-status, checkin-out, history, host-info, profile, registration, request, visit, visit-details.
- **Shell:** `visitor/_shell`.

### person
- **Dashboard:** `/person`.
- **Shell:** `person/layout.tsx`.

### family
- **Dashboard:** `/family`.
- **Accessible pages:** family, family/passes.
- **Shell:** `family/layout.tsx`.

### emo
- **Dashboard:** `/emo`.
- **Accessible pages:** complaints/*, profile.
- **Shell:** `emo/_shell`.

### dean
- **Dashboard:** `/admin/overview` (shares admin dashboard).
- **Shell:** `AdminShell`.

### chief_warden
- **Dashboard:** `/principal/approvals` (shares principal dashboard).
- **Shell:** `PrincipalDesktopShell`.

### controller_examinations
- **Dashboard:** `/oie` (shares oie dashboard).
- **Shell:** `oie/_shell`.

---

## Role-aware redirect behavior (login → dashboard)

`HOME_DEFAULT_ROUTE` (middleware) and `getDefaultRouteForRole` (server policy) map each role to a default landing. Notable cross-role folding:
- `sysadmin` → `/admin` (admin overview) — NOT own `/sysadmin` dashboard.
- `warden` → `/principal` (folded legacy role).
- `parent` → `/guardian` (shares guardian dashboard).
- `dean` → `/admin`.
- `chief_warden` → `/principal/approvals`.
- `controller_examinations` → `/oie`.
- `addl_controller_*` → `/exam-branch`.
- `hostel` → `/hostel-manager`.
- `subject_faculty` → `/faculty`.

---

## Cross-role navigation concerns identified

1. **No dedicated navigation shell** for admin (AdminShell is a no-op) — admin pages lack consistent sidebar/breadcrumbs.
2. **sysadmin default route points to admin dashboard** — violates "every role returns to its own dashboard."
3. **Several roles fold into another role's dashboard** (warden→principal, parent→guardian, dean→admin, chief_warden→principal, controller_examinations→oie) — need confirmation these are explicit business requirements.
4. **Role shells without AuthGuard** (hod, principal, vice_principal, exam_branch, oie, mess, hostel_manager, deputy_warden, caretaker, guardian, staff, visitor, person, family, emo, warden, faculty) — rely only on middleware HTML gating; client-side role enforcement inconsistent.
5. **Breadcrumbs inconsistent** — present on some pages, absent on others.
6. **Operator worker role** renders no rail (children only) — navigation via bottom bar only on mobile.

---

## NEXT
Proceed to Phase 3: classify every page into role-exclusive / multi-role / common → `03-page-ownership-matrix.md`.
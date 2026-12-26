# Phase 3 — Page Ownership Matrix

Source of truth: `src/app/` page files on disk, role shell layouts, route census (524 pages), `UI_ROUTE_CENSUS.md`.

Classification legend:
- **A — Role-exclusive:** belongs to exactly one role; dedicated role-specific experience.
- **B — Multi-role feature:** underlying service shared, but each role has its own page/permission/navigation entry/actions. Do NOT force all roles into one interface.
- **C — Common system:** profile, account settings, notifications, help, auth — may be shared but must preserve role context + correct permissions.

---

## A — Role-exclusive pages

### Admin (`/(admin)/admin/*`)
Owned by `admin` (also dean via folded dashboard).
- `/admin/dashboard`, `/admin/overview` — admin command centre KPIs.
- `/admin/users`, `/admin/roles`, `/admin/permission-policies` — user & RBAC config.
- `/admin/gates/*`, `/admin/gate-device-configuration` — gate device management.
- `/admin/alerts/*`, `/admin/anomalies` — alert operations.
- `/admin/attendance/*`, `/admin/attendance/policy` — attendance policy.
- `/admin/audit-logs` — admin audit.
- `/admin/cases`, `/admin/complaints/*` — admin-level complaints config (categories/chains).
- `/admin/classes/*`, `/admin/subjects`, `/admin/faculty/*`, `/admin/students/*`, `/admin/staff/*` — academic/staff/student master data.
- `/admin/departments/*`, `/admin/parents` — org data.
- `/admin/mess/*` — admin mess oversight.
- `/admin/notification-settings`, `/admin/settings`, `/admin/registration`, `/admin/regulations`, `/admin/reports`, `/admin/sessions`, `/admin/sms/*`, `/admin/support`, `/admin/sustainability`, `/admin/timetable`, `/admin/visitors`, `/admin/workers/*`, `/admin/workflow-configuration`.
- `/(admin)/identity/*` (~20 routes) — identity/OIDC/providers/keys/config.
- `/admin/health`, `/admin/occupancy`, `/admin/ops`, `/admin/lockdown`, `/admin/muster`, `/admin/movements`, `/admin/resource-permissions`, `/admin/kb`, `/admin/events`, `/admin/exceptions/*`, `/admin/faculty-assignments`, `/admin/holidays`, `/admin/imports/*`, `/admin/institutional-configuration`, `/admin/parents`, `/admin/permission-policies`, `/admin/profile/*`.

### Sysadmin (`/(sysadmin)/sysadmin/*`)
Owned by `sysadmin`. ~90 routes: dashboard, gates, students, staff, audit, alerts, analytics, deployments, monitoring, infra, integrations, jobs, roles, reports, retention, safety, scheduled-jobs, scheduling, security, sms/templates, support, system, webhooks.

### Supervisor (`/(supervisor)/supervisor/*`)
Owned by `supervisor` (also principal/admin/sysadmin via AuthGuard).
- gates/activity, gates/live, gates/wall, response/*, shift/*, team/*, hierarchy, home, reports, profile, security.

### Operator (`/(operator)/*`)
Owned by `operator` (worker shares shell).
- `/operator` (Gate Desk), gate-records, stats, transactions, exceptions, announcements, hierarchy, lookup, manual-entry, pass-verification, notifications, profile, password, kiosk-pin, mode, gate/[gateId].
- Worker: history, profile, shifts, work-orders.

### Student (`/(student)/student/*`)
Owned by `student` (admin/sysadmin via AuthGuard).
- dashboard, academics, marks, attendance*, today-class, timetable, class-dashboard, exams, assignments, materials, class-requests, coordinator, fees, scholarships, passes*, permissions*, hostel-mess, mess*, mess-bill, complaints*, anti-ragging, notifications*, profile*, id, services, sos, campus, history, recap, leave-requests, gate-pass, knowledge, library, bridge, calendar, my-events, qr, mess/token/[eventId], achievements, activity, request-tracking.

### Faculty (`/faculty/*`)
Owned by `faculty` (subject_faculty alias).
- attendance, assignments, bridge, evaluations, imports, internal-exams, marks, materials, mentees, notifications, periods, profile, schedule, spatial-map, timetable.

### HOD (`(approver)/hod/*`)
Owned by `hod`.
- dashboard, home, approvals/*, classes/*, faculty/*, students, contents, pulse, attendance, freeze-status, class-reviews, exam-review, flexible-class, records, reports, profile, hierarchy, complaints/[id].

### Principal (`(approver)/principal/*`)
Owned by `principal` (chief_warden folded here).
- approvals/*, attention, cases, circulars, decisions, emergency, escalations, examinations, governance/*, hierarchy, home, operations/*, os/*, passes, people/*, profile.

### Vice Principal (`(approver)/vice-principal/*`)
Owned by `vice_principal`.
- academics/*, analytics, approvals/*, attendance-exceptions, decision-history, delegated-responsibilities, department-performance, escalated-requests, examinations, hierarchy, history/*, home, hostel-security-summaries, pending-approvals, profile.

### Exam Branch (root `exam-branch` + `(approver)/oie`)
Owned by `exam_branch` (addl_controller_* aliases here).
- exam-branch: calendar, discrepancies, docs, hierarchy, home, oie-approval-requests, oie-handoff, profile, records, reports, verification.
- exam/superintendent (exam_superintendent): home, incidents, reports, schedule.

### OIE (`(approver)/oie/*`)
Owned by `oie` (controller_examinations folded here).
- access-exceptions, bridge, candidate-attendance, decision-history, exam-branch-coordination, exam-ops, examination-day-access, examination-reports, hierarchy, profile, queue/*, records, regulations.

### Mess (`/(mess)/mess/*`)
Owned by `mess_incharge`.
- consumption-reports, daily-meal-counts, inventory-stock, live, meal-attendance, menu-management, mess-issues, operational-requests, polls, profile, reviews, scan*, special-events, special, verify-token.

### Hostel Manager (`(approver)/hostel-manager/*`)
Owned by `hostel_manager` (hostel alias).
- allocation, complaints/*, hierarchy, home, housekeeping-tasks, maintenance, profile, residents, resource-management, rooms.

### Deputy Warden (`(approver)/deputy-warden/*`)
Owned by `deputy_warden`.
- complaints/*, curfew-oversight, curfew, daily-overview, decision-history, delegated-approvals, gate-movement, hierarchy, incident-reporting, leave-requests, profile, shift-handover.

### Caretaker (`(approver)/caretaker/*`)
Owned by `caretaker`.
- complaints/*, home, maintenance, mess, profile, workers.

### Guardian / Parent (`(approver)/guardian/*`)
Owned by `guardian` (parent shares dashboard).
- child-attendance, child-movement, child-requests, child-status, child, contact-info, movement-info, notifications, pass-leave-submission, passes, profile, request-status, settings, visit-schedule.

### Staff (`(approver)/staff/*`)
Owned by `staff`.
- assigned-tasks, circulars, duties, history, leaves, my-day, my-profile, notifications, profile, request-status, requests.

### Visitor (root `/visitor`)
Owned by `visitor`.
- approval-status, checkin-out, history, host-info, profile, registration, request, visit, visit-details.

### Person (`(person)/person`)
Owned by `person`. Shell only (`person/layout.tsx`).

### Family (`(family)/family`)
Owned by `family`.
- family, family/passes.

### Emo (`(approver)/emo/*`)
Owned by `emo`.
- complaints/*, profile.

### Warden (root `/warden`)
Legacy folded to principal. Page: `/warden/page.tsx`.

---

## B — Multi-role feature pages (per-role experiences required)

| Feature | Role pages (each owns its own page + nav entry + permissions) |
|---|---|
| **Complaints / tickets** | Student: `/student/complaints*` (file, view). HOD: `/(approver)/hod/complaints/[id]`. Hostel Manager: `/(approver)/hostel-manager/complaints*`. Caretaker: `/(approver)/caretaker/complaints*`. Deputy Warden: `/(approver)/deputy-warden/complaints*`. Emo: `/(approver)/emo/complaints*`. Admin: `/(admin)/admin/complaints/categories`, `/chains` (config only). |
| **Notifications** | Student: `/student/notifications*` (+ `/student/notifications/alerts`, `/announcements`). Operator: `/operator/notifications`. Admin: `/(admin)/admin/notification-settings`. Common: `/settings/notifications`. |
| **Profile / settings** | Every role has `/{role}/profile` (student, hod, principal, vp, oie, mess, hostel-manager, deputy-warden, caretaker, guardian, staff, visitor, faculty, worker, operator). Common: `/profile`, `/profile/personal`, `/settings`, `/settings/password`. |
| **Academics / classes** | Admin: `/(admin)/admin/classes*`, `/subjects`. Faculty: `/faculty/attendance`, `/faculty/assignments`, `/faculty/marks`, `/faculty/timetable`. Student: `/student/attendance*`, `/student/marks`, `/student/exams`, `/student/assignments`, `/student/timetable`, `/student/class-dashboard`. HOD: `/hod/classes*`, `/hod/faculty/attendance`, `/hod/students`. |
| **Mess / food** | Admin: `/(admin)/admin/mess*`. Mess incharge: `/(mess)/mess/*`. Student: `/student/mess*`, `/student/mess-bill`, `/student/mess/token/[eventId]`. Caretaker: `/(approver)/caretaker/mess`. |
| **Gate / access** | Admin: `/(admin)/admin/gates*`. Operator: `/operator`, `/gate/[gateId]`, `/operator/pass-verification`. Student: `/student/passes*`, `/student/gate-pass`. Visitor: `/visitor/checkin-out`, `/visitor/visit`. Caretaker: `/hostel/permissions`. |
| **Support / help** | Admin: `/(admin)/admin/support`. Common: `/support`, `/help`. Student: via Authority Bridge → complaints. |
| **Announcements / circulars** | Admin: `/(admin)/admin/circulars*`, `/announcements`. Staff: `/(approver)/staff/circulars`. Common: `/campus`, `/campus-feed`. |
| **Attendance** | Admin: `/(admin)/admin/attendance*`. Faculty: `/faculty/attendance`. Student: `/student/attendance*`. HOD: `/hod/faculty/attendance`, `/hod/attendance`. |
| **Passes / permissions** | Admin: `/(admin)/admin/passes`. Student: `/student/passes*`, `/student/permissions*`, `/student/pass-application`. Visitor: via registration/request. Caretaker: `/hostel/permissions`. |

**Ownership rule:** Each role's feature page lives under that role's segment and is reachable only from that role's navigation. Shared backend APIs are reused; the UI is role-specific.

---

## C — Common system pages (shared, preserve role context)

| Page | Route | Owner | Role context preserved? |
|---|---|---|---|
| Login | `/login`, `/login/[role]`, `/login/operator` | public (auth) | role selector present |
| Home landing | `/` | public | redirects to role dashboard via middleware |
| Forbidden | `/forbidden` | system | generic |
| Unauthorized | `/unauthorized` | system | generic |
| Session expired | `/session-expired` | system | generic |
| Maintenance | `/maintenance` | system | generic |
| Offline | `/offline` | system | generic |
| Profile | `/profile`, `/profile/personal` | shared | needs role context |
| Settings | `/settings`, `/settings/notifications`, `/settings/password` | shared | needs role context |
| Help | `/help` | shared | generic |
| About | `/about` | public | generic |
| Terms / Privacy | `/terms`, `/privacy` | public | generic |
| Cookies | `/cookies` | public | generic |
| Notifications (global) | `/settings/notifications` | shared | needs role context |
| Support | `/support` | shared | needs role context |
| Campus | `/campus` | shared | public-ish |
| Directory | `/directory` | shared | |
| Hierarchy | `/hierarchy` | shared | |
| Org-map | `/org-map` | shared | |
| My Passes | `/my-passes` | shared | |
| Chat | `/chat` | shared | role-aware (student hub) |
| Bootstrap | `/bootstrap` | account setup | |
| Lock | `/lock` | shared | |
| Security | `/security`, `/security/[category]` | shared | |
| Reset password | `/reset-password` | auth | |
| Forgot password | `/forgot-password` | auth | |

---

## Cross-role navigation concerns (from Phases 1-2)

1. **sysadmin default route → `/admin/overview`** (not own `/sysadmin` dashboard) — Phase 8 violation.
2. **Roles folded into another role's dashboard** (warden→principal, parent→guardian, dean→admin, chief_warden→principal, controller_examinations→oie, addl_controller_*→exam-branch, hostel→hostel-manager, subject_faculty→faculty) — confirm these are explicit business requirements.
3. **AdminShell is a no-op** — admin has no dedicated sidebar/breadcrumbs (navigation gap).
4. **Several role shells lack AuthGuard** — client-side role enforcement inconsistent (hod, principal, vp, exam_branch, oie, mess, hostel_manager, deputy_warden, caretaker, guardian, staff, visitor, person, family, emo, warden, faculty).
5. **Breadcrumbs inconsistent** — present on some pages, absent on others.

---

## NEXT
Proceed to Phase 4: design and implement role-aware routing (centralized route resolver considering auth, active role, permissions, page ownership, shared-page config, route params, nav context).
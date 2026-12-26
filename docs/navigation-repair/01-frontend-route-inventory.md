# Phase 1 — Frontend Route Inventory

## Source of truth
Inspected actual implementation: `src/app/` Next.js App Router, `src/middleware.ts` (auth gates), `src/server/policy/routes.ts` (default routes), role shell layouts, and `UI_ROUTE_CENSUS.md` (524 discovered UI pages). Verified against actual page files on disk.

---

## 1. Route framework
Next.js App Router (`src/app/`). Route groups via `(parentheses)` segments; dynamic segments via `[param]`.

## 2. Authentication guards
- `src/middleware.ts` — edge-level: home-page role redirect (`HOME_DEFAULT_ROUTE`), protected-HTML-prefix gating (`GATE_ON_HTML_ROUTES`), CSRF, CSP nonce.
- `src/components/shared/AuthGuard.tsx` — client-side role guard (`allowedRoles`), session hydration via `authStore`, redirects to `/login?role=...&next=...`, falls back to `getDefaultRouteForRole` on unauthorized role.
- `src/lib/route-helpers.ts` → `src/server/policy/routes.ts` — `ALL_ROLES` (26 roles) + `getDefaultRouteForRole(role, gateId)`.

## 3. Top-level route groups & role dashboards

| Role group | Layout shell | Entry route | Dashboard route | Shell component | AuthGuard allowedRoles |
|---|---|---|---|---|---|
| admin | `(admin)` | `/admin` | `/admin/overview` | `AdminShell` (no-op) | none (no AuthGuard) |
| sysadmin | `(sysadmin)` | `/sysadmin` | `/sysadmin` | `SysAdminShell` | none |
| supervisor | `(supervisor)` | `/supervisor` | `/supervisor` | `SupervisorShell` | supervisor, principal, admin, sysadmin |
| operator | `(operator)` | `/operator` | `/operator` | `OperatorShell` + `GateAwareOperatorShell` | operator, worker |
| student | `(student)` | `/student` | `/student/dashboard` | `RoleResponsiveShell` + `RoleSidebar` | student, admin, sysadmin |
| faculty | `faculty` (root layout) | `/faculty` | `/faculty` | `faculty/layout.tsx` | — |
| warden | root | `/warden` | `/warden` | `warden/page.tsx` | — |
| hod | `(approver)/hod` | `/hod` | `/hod/dashboard` | `HodDesktopShell` + `HodSidebar` | — |
| principal | `(approver)/principal` | `/principal` | `/principal/approvals` | `PrincipalDesktopShell` | — |
| vice_principal | `(approver)/vice-principal` | `/vice-principal` | `/vice-principal` | `VPDesktopShell` | — |
| exam_branch | `(approver)/oie` + root `exam-branch` | `/exam-branch` | `/exam-branch` | `exam-branch/_shell` | — |
| exam_superintendent | root | `/exam/superintendent` | `/exam/superintendent` | — | — |
| oie | `(approver)/oie` | `/oie` | `/oie` | `oie/_shell` | — |
| mess_incharge | `(mess)` | `/mess` | `/mess` | `(mess)/mess/_shell` | — |
| hostel_manager | `(approver)/hostel-manager` | `/hostel-manager` | `/hostel-manager` | `hostel-manager/_shell` | — |
| deputy_warden | `(approver)/deputy-warden` | `/deputy-warden` | `/deputy-warden/home` | `deputy-warden/_shell` | — |
| caretaker | `(approver)/caretaker` | `/caretaker` | `/hostel/permissions` | `caretaker/_shell` | — |
| guardian | `(approver)/guardian` | `/guardian` | `/guardian` | `guardian/_shell` | — |
| parent | `(approver)/guardian` | `/guardian` | `/guardian` | `guardian/_shell` | — |
| staff | `(approver)/staff` | `/staff` | `/staff` | `staff/_shell` | — |
| worker | `(operator)/worker` | `/worker` | `/worker` | `worker/_shell` | — |
| visitor | root | `/visitor` | `/visitor` | `visitor/_shell` | — |
| person | `(person)` | `/person` | `/person` | `person/layout.tsx` | — |
| family | `(family)` | `/family` | `/family` | `family/layout.tsx` | — |
| emo | `(approver)/emo` | `/emo` | `/emo` | `emo/_shell` | — |
| dean | `(admin)` | `/admin` | `/admin/overview` | `AdminShell` | — |
| chief_warden | `(approver)/principal` | `/principal` | `/principal/approvals` | `PrincipalDesktopShell` | — |
| controller_examinations | `(approver)/oie` | `/oie` | `/oie` | `oie/_shell` | — |

Middleware `PROTECTED_HTML_PREFIXES`: `/admin`, `/sysadmin`, `/student`, `/operator`, `/guardian`, `/caretaker`, `/deputy-warden`, `/faculty`, `/hod`, `/hostel`, `/hostel-manager`, `/oie`, `/permissions`, `/emo`, `/principal`, `/staff`, `/worker`, `/vice-principal`, `/supervisor`, `/mess`, `/exam`, `/exam-branch`, `/gate`, `/visitor`, `/person`, `/campus`, `/onboarding`, `/settings`.

AuthGuard path→targetRole mapping: `/sysadmin`→sysadmin, `/admin`→admin, `/gate|/operator`→operator, `/student`→student, `/guardian`→guardian, `/worker`→worker, `/supervisor`→supervisor, `/principal`→principal, `/vice-principal`→vice_principal, `/mess`→mess_incharge, `/hostel-manager`→hostel_manager, `/deputy-warden`→deputy_warden, `/caretaker`→caretaker, `/exam-branch`→exam_branch, `/exam/superintendent`→exam_superintendent, `/oie`→oie, `/hod`→hod, `/emo`→emo, `/staff`→staff, `/faculty`→faculty, `/person`→student.

---

## 4. All page routes (from `UI_ROUTE_CENSUS.md`, 524 pages)

### Common / public
`/`, `/about`, `/bootstrap`, `/campus`, `/chat`, `/circulars/share/[token]`, `/forbidden`, `/help`, `/lock`, `/login`, `/login/[role]`, `/login/operator`, `/mess/default`, `/org-map`, `/profile`, `/profile/personal`, `/reset-password`, `/security`, `/security/[category]`, `/settings`, `/settings/notifications`, `/settings/password`, `/support`, `/terms`, `/privacy`, `/cookies`, `/autopilot`, `/directory`, `/hierarchy`, `/my-passes`, `/offline`, `/sitemap`, `/robots`, `/metrics`, `/opengraph-image`.

### Admin (`/(admin)/admin/*`)
`/admin`, `/admin/dashboard`, `/admin/overview`, `/admin/users`, `/admin/gates`, `/admin/alerts`, `/admin/passes`, `/admin/analytics/*`, `/admin/attendance/*`, `/admin/audit-logs`, `/admin/cases`, `/admin/circulars/*`, `/admin/classes/*`, `/admin/complaints/*`, `/admin/departments/*`, `/admin/devices`, `/admin/events`, `/admin/exceptions/*`, `/admin/faculty/*`, `/admin/faculty-assignments`, `/admin/gate-device-configuration`, `/admin/gates/*`, `/admin/health`, `/admin/holidays`, `/admin/imports/*`, `/admin/institutional-configuration`, `/admin/kb`, `/admin/lockdown`, `/admin/mess/*`, `/admin/movements`, `/admin/muster`, `/admin/notification-settings`, `/admin/occupancy`, `/admin/ops`, `/admin/parents`, `/admin/permission-policies`, `/admin/profile/*`, `/admin/registration`, `/admin/regulations`, `/admin/reports`, `/admin/resource-permissions`, `/admin/roles`, `/admin/sessions`, `/admin/settings`, `/admin/sms/*`, `/admin/staff/*`, `/admin/student-representatives`, `/admin/students/*`, `/admin/subjects`, `/admin/support`, `/admin/sustainability`, `/admin/timetable`, `/admin/users`, `/admin/visitors`, `/admin/workers/*`, `/admin/workflow-configuration`, plus `/(admin)/identity/*` (~20 sub-routes).

### Approver group (`/(approver)/*`)
Caretaker, deputy-warden, emo, hod, hostel-manager, hostel, oie, principal, staff, vice-principal, faculty, guardian — each with `home`, `dashboard`, `profile`, `complaints`, etc. (see census PAGE-077 to PAGE-261).

### Student (`/(student)/student/*`)
`/student`, `/student/dashboard`, `/student/academics`, `/student/marks`, `/student/attendance*`, `/student/today-class`, `/student/timetable`, `/student/class-dashboard`, `/student/exams`, `/student/assignments`, `/student/materials`, `/student/class-requests`, `/student/coordinator`, `/student/fees`, `/student/scholarships`, `/student/passes*`, `/student/permissions*`, `/student/hostel-mess`, `/student/mess*`, `/student/mess-bill`, `/student/complaints*`, `/student/anti-ragging`, `/student/notifications*`, `/student/profile*`, `/student/id`, `/student/services`, `/student/sos`, `/student/campus`, `/student/history`, `/student/recap`, `/student/leave-requests`, `/student/gate-pass`, `/student/knowledge`, `/student/library`, `/student/bridge`, `/student/calendar`, `/student/campus`, `/student/my-events`, `/student/qr`, `/student/mess/token/[eventId]`, `/student/achievements`, `/student/activity`, `/student/request-tracking`, `/student/security...`

### Operator (`/(operator)/*`)
`/operator`, `/operator/gate-records`, `/operator/stats`, `/operator/transactions`, `/operator/exceptions`, `/operator/announcements`, `/operator/hierarchy`, `/operator/lookup`, `/operator/manual-entry`, `/operator/pass-verification`, `/operator/notifications`, `/operator/profile`, `/operator/password`, `/operator/kiosk-pin`, `/operator/mode`, `/gate/[gateId]`, `/worker/*`.

### Sysadmin (`/(sysadmin)/sysadmin/*`)
~90 pages: dashboard, gates, students, staff, audit, alerts, analytics, deployments, monitoring, etc.

### Faculty (`/faculty/*`)
`/faculty/attendance`, `/faculty/assignments`, `/faculty/bridge`, `/faculty/evaluations`, `/faculty/imports`, `/faculty/internal-exams`, `/faculty/marks`, `/faculty/materials`, `/faculty/mentees`, `/faculty/notifications`, `/faculty/periods`, `/faculty/profile`, `/faculty/schedule`, `/faculty/spatial-map`, `/faculty/timetable`.

### Warden
`/warden`.

### Exam branch
`/exam-branch` + `/exam-branch/calendar`, `/discrepancies`, `/docs`, `/hierarchy`, `/home`, `/oie-approval-requests`, `/oie-handoff`, `/profile`, `/records`, `/reports`, `/verification`; `/exam/superintendent` + `/home`, `/incidents`, `/reports`, `/schedule`.

---

## 5. Navigation primitives in use
- `next/link` — route destinations.
- `DrillDownNav` — quick-jump links (student/admin dashboards).
- `RoleSidebar` / `RoleResponsiveShell` — single-mount responsive shell + sidebar with `NavEntry` manifest (`NavLink`/`NavGroup`, `when(ctx)` predicates).
- `RoleNotificationBell`, `RoleSearchBar`, `ProfileSwitcher` — header.
- `Breadcrumbs` — present on some pages (inconsistent).
- `WidgetBoundary`, `LoadingStates` (PageLoading/Spinner) — loading/error states.
- Operator: `OperatorDrawer` + bottom nav + `OPERATOR_NAV_GROUPS` config.
- HOD: `HodSidebar` + `HodDesktopShell` + `Hod_NAV`.

---

## 6. Loading / error states
Each role group segment has `loading.tsx`/`error.tsx`/`not-found.tsx` siblings (admin, approver, operator, student, supervisor, sysadmin). Root has `loading.tsx`, `error.tsx`, `global-error.tsx`, `not-found.tsx`. `AuthGuard` renders a loading spinner during hydration.

---

## 7. Known gaps (from existing docs)
- 95 components in `src/components/*` have zero importers (UNWIRED-UI.md).
- Some pages lack `loading.tsx`/`error.tsx` siblings (route-inventory.md R10).
- Not every page has breadcrumbs or back navigation (navigation-map.md).
- Role → dashboard mapping not consistently enforced: e.g. `sysadmin` default route points to `/admin` (lands on `/admin/overview`), `warden` folded to `/principal`.

---

## NEXT
Proceed to Phase 2: discover every role and its dashboard → `02-role-dashboard-matrix.md`.
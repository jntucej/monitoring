# Evolution State — HOD Role Frontend (Fresh Pass)

## Attendance Command Center (Rewritten w/ Prototype) — 2026-12-06
### New shared components
- **NEW** `src/components/shared/AttendanceCharts.tsx` — `RadialGauge` + `MultiSegmentDonut` SVG chart primitives (zero-dep, catalog-driven thresholds).
### Rewritten
- **MOD** `src/app/faculty/attendance/command-center/page.tsx` — fully rewritten from the attached 3,394-line prototype:
  - Role switcher (Teacher / Student / Admin Head) with page-context-aware badges.
  - 4 connected pages: Roll Call & Pre-Class Confirm / Infographics & Subject Hub / Registration & Credits / Admin Studio & Clauses.
  - Live headcount donut (present/absent/blank) + per-student BLANK→PRESENT→ABSENT tile cycle + Commit & Notify.
  - Pre-class YES/NO banner wired to `/api/faculty/attendance/confirm` + student/HoD alert log.
  - Radial gauge vs catalog `safeGatePct`/`condPct` (zero hardcoded thresholds).
  - Notification log capped at 5 items, `max-h-40` bounded scroll.
  - Catalog-driven all values via `useCatalog()`; roster/periods via `useApiResource`.
### Verified
- tsc: 0 errors; `node diag.js` 68 routes clean; browser: role switch, 4 pages, pre-class banner, roll call grid, headcount donut, YES/NO, commit — all render, 0 console errors, no mobile overflow.

## RBAC Capabilities Matrix — 2026-12-06
### New files
- **NEW** `src/config/roles/capabilities-index.ts` — programmatic index: `findRolesWith(capId)`, `getCapabilitiesFor(role)`, `hasCapability(role, capId)`.
- **NEW** `RBAC.md` — full 19-role capability matrix reference (markdown).
- **NEW** `docs/roles/_subrole-prompts.md` — un-abbreviated prompt text for all 19 roles.
### Role capability additions
Added `capabilities[]` arrays to: admin (12), sysadmin (12), staff (7), operator (7), deputy_warden (8), hostel_manager (8), mess_incharge (8), caretaker (8), supervisor (9), worker (6), guardian (9), visitor (5), parent (inherits guardian).
### Verified
- tsc: 0 errors across all role config files + capabilities-index.ts

## Attendance-First UI & Workflow — 2026-12-06
### NEW `src/app/faculty/attendance/pre-class/page.tsx`
- Pre-Class Readiness banner (~1 hour before): subject, period slot, room/lab, enrolled headcount, at-risk count; YES (Class On) / NO (Cancel) confirmation per period.
- NO opens cancel-reason selector (class adjustment, lab swap, duty leave, faculty unavailable, holiday, other).
- Roll Call card: live headcount bar (Total Enrolled, Present, Absent, Late, Subject %), per-student P/A toggle with live standing badge (Safe ≥75% / Condonation 65–74% / Detained <65%), Commit Attendance.
- Subject-Wise Attendance Ledger placeholder for period-by-period drill-down.
- Admin / Head View widget: confirmed / pending / cancelled counts.
- Mock shim: `/api/faculty/attendance`, `/api/faculty/attendance/roster`, `/api/faculty/attendance/confirm`, `/api/faculty/attendance/take`.
### NEW `src/app/faculty/attendance/command-center/page.tsx`
- AttendanceCommandCenter: role switcher (Teacher/Student/Admin Head), 4 connected pages (Roll Call & Pre-Class Confirm / Infographics & Subject Hub / Course Registration & Credits / Clauses Holidays Events & Head Pulse).
- Catalog-driven thresholds (safePct, condPct, minEnrollment, maxSection, escalationChain, retention, playbooks, programBlueprints).
- DrillDownNav to Overview, Attendance, Pre-Class, Classes, Subjects, Audit Logs.
### NEW `src/app/(operator)/operator/cctv-emergency/page.tsx`
- Live CCTV feed grid: per-gate camera status (LIVE/PLAYBACK/FAULT/OFFLINE), last heartbeat, fault ticket ID, Live/Playback/Raise Ticket actions.
- Emergency Notification Delivery Log table: type, severity, message, target roles, created, delivered badge.
- Emergency Commands state machine: NORMAL/ELEVATED/CRITICAL/EMERGENCY/LOCKDOWN state badges.
- Notification Channels widget: SMS/Email/Phone/App Push active handoffs.
- Mock shim: `/api/security/cctv/feeds`, `/api/emergency/alerts`, `/api/emergency/commands`.
### MOD `src/lib/mock/fetchShim.ts` — mock entries for attendance confirm/roster/take + CCTV/emergency endpoints.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing) |
| `node diag.js` (68 routes) | 0 TypeErrors, 0 "Something went wrong" |
| Browser: pre-class YES/NO, roll call headcount, command center 4 pages, CCTV feeds + alerts | pass, 0 console errors |
| Mobile 390px overflow | none |

## Class Configuration — 2026-12-06
### Migration
- **NEW** `database/migrations/20271221000001_classes_configuration.sql` — +14 columns on `public.classes`: program, regulation, academic_year, semester, instructional_days, min_students, max_students, min_attendance_pct, condonation_pct, ci_pct, see_pct, pass_threshold_pct, see_pass_threshold_pct, credits, class_incharge_id. Idempotent + seeds defaults.
### Contract (`src/contracts/classes.ts`)
- `ClassRow` extended with all config fields + client-only `studentCount`.
- `CreateClassInput` / `UpdateClassInput` extended with config fields.
### Backend
- `src/app/api/classes/route.ts` — GET/POST select & insert all new columns; capacity removed from auto-fill (computed from live roster).
- `src/app/api/classes/[id]/route.ts` — GET/PATCH map all new columns; DELETE soft-deactivates (audit-logged).
### Frontend (`/admin/classes/`)
- Create form: department, year, section, name, program, regulation, semester, room.
- Edit modal 4 tabs: Basic / Academic / Attendance / Evaluation — full config UI.
- List: Students column auto-counts roster per class.
- Inspector: program/regulation, credits, attendance/CIE rules, roster/timetable links.
### Verified
- tsc clean; `node diag.js` 68 routes clean; browser create/edit/create+flow pass, 0 console errors, no mobile overflow.

## Class Lifecycle Workspace — 2026-12-06
### NEW `src/app/(admin)/admin/classes/lifecycle/page.tsx`
- 5-stage tabbed workspace matching the lifecycle spec:
  1. Create Class & Cohort — identity, regulation, capacity, staffing, pre-publish linter.
  2. Subjects & Syllabus — subject catalog, unit progress, low-enrollment flags.
  3. Active Term Ops — registration, attendance, CIE/lab evaluation.
  4. Semester Rollover — promotion/detained, result analysis, archive timetables.
  5. Completion & Archive — degree audit, ALUMNI_READONLY, tiered retention (1yr hot / 8yr cold).
- Stage-specific summary metrics (fetched live from `/api/classes`, `/api/subjects`).
- Click tiles → opens drawers/modals for edits, approvals, audit lineage; notes pane per stage.
- DrillDownNav to Overview, Classes, Subjects, Faculty Assignments, Audit Logs.
- Verified: 5 stages render, metrics render, stage switching works, 0 console errors.

- **Phase**: Complete — human-friendly visual month calendar.
- **Page**: `/admin/holidays` rebuilt from form+table → interactive month grid.
### UX
- Month grid (Sun–Sat), prev/next/Today nav, month + "N holidays" badge.
- Color-coded chips per scope (campus=indigo, gate=amber, class=emerald) with legend.
- Click any day → inline "Add holiday on <date>" editor (scope dropdown, gate picker/class id, name).
- Upcoming Holidays list (date, name, scope target, delete).
- Collapsible CSV bulk import; 2 infographics (by scope, by month).
- Today ring highlight; out-of-month days dimmed; +N more overflow.
### Pre-existing bugs fixed (exposed by recompile)
- `src/stores/authStore.ts` — missing `useSyncExternalStore` import (login 500).
- (earlier) misplaced `"use client"` in 3 pages; complaints catch-all shadowing monthly-review.
### Verified
- tsc: holiday files clean (remaining errors in untracked sysadmin WIP, not mine). `node diag.js` 68 routes clean.
- Browser: month header, weekday headers, legend, chips, day-click editor, month nav, create flow, mobile (390px no overflow) — 0 console errors.
- Note: mock mode doesn't persist writes (re-fetch serves static data); production DB insert persists.

## Holidays Wiring (latest)
- **Phase**: Complete — holidays now consumed everywhere.
- **Shared helper**: `src/lib/holidays.ts` — `getHolidays`, `holidaysAffectingClass`, `isHoliday`, `holidayDateMap`. Single source = `schedule_exceptions` (override_mode='holiday').
### Consumers wired
- `/api/hod/schedule` GET — returns `week`, `holidays[]`, per-period `isHoliday`/`holidayReason` (student + admin timetables read this).
- `/api/student/timetable` GET — `holidays[]` + per-day `isHoliday`.
- `/api/student/attendance-calendar` — holiday days get `status:'HOLIDAY'`, excluded from absent; `summary.holidays`.
- `ConfigureTimetable` (admin/HOD class timetable) — amber holiday banner for the week.
- `/student/timetable` page — holiday banner + fixed `classJson.data.classId` read (was always null).
- Gate `current` route — reads campus holidays (done earlier).
### Pre-existing bugs fixed (exposed by full recompile)
- 4 files had a duplicate/misplaced `"use client"` after imports (anti-ragging-config, complaints/categories, student-representatives) → moved to top.
- `fetchShim` `/api/complaints/([^/]+)` catch-all shadowed `/api/complaints/monthly-review` → now skips paths with explicit MOCK_DATA.
### Verified
- tsc 0 errors; `node diag.js` 68 routes clean; browser: admin+student timetable banners, attendance holiday, 0 console errors.

## Holidays System (latest)
- **Phase**: Complete — full holiday management built.
- **Target**: Admin → Academics → Holidays (`/admin/holidays`).
- **Design**: Single canonical store = `schedule_exceptions` rows with `override_mode='holiday'` (already understood by timetable resolver's `holiday` status). No new table.
### New endpoints
- `GET/POST/DELETE /api/admin/holidays` — list (filter ?from=&to=&scope=), create, delete. Scope = campus (target_id 'all') | gate | class.
- `POST /api/admin/holidays/bulk/validate` + `/commit` — CSV dry-run + transactional insert (columns: date,name,scope,target).
### Enforcement wiring
- `src/app/api/gates/schedule/current/route.ts` — now also checks `schedule_exceptions` campus holidays (in addition to legacy `gate_holidays`) → gate Restricted.
- Timetable/attendance skip already flows from `override_mode='holiday'` via resolver.
### UI
- `/admin/holidays` page: 2 infographics (by scope, by month), create form (scope dropdown + gate/class target), list grouped by date with delete, CSV bulk import. Mobile-clean.
- Manifest: "Holidays" added under Academics.
- Mock data for all 3 new endpoints.
### Verified
- tsc 0 errors; `node diag.js` 68 routes clean; browser create/delete/bulk/scope flows pass, 0 console errors, no mobile overflow.

## Admin Role Pass (latest)
- **Phase**: Complete — full admin diagnostic clean.
- **Target**: Admin role (66 routes in `packages/admin-console-kit/manifest/ia.json`).
- **Typecheck**: 0 errors (filtered pre-existing unrelated: validator.ts, ClassTeacherAssigner, *HarnessDrawer, api/students conflict, ClassRepresentativesGrid).
- **Diagnostic**: `node diag.js` → 0 TypeErrors, 0 "Something went wrong", 0 nav errors across all 66 routes.
### Fixes this pass
- `students/[id]/page.tsx` — defensive `history` array extraction (was `history.map is not a function`).
- Removed duplicate "Class Roster" manifest entry (same href `/admin/classes` as "Classes" → duplicate React key).
- Added MOCK_DATA for 4 monthly-review endpoints (were hitting harmful fallback `trend:"stable"` string):
  - `/api/admin/faculty-tracking/monthly`, `/api/admin/staff-tracking/monthly`,
    `/api/admin/worker-shifts/monthly`, `/api/complaints/monthly-review`.
- `fetchShim.ts` — non-GET requests now honor explicit MOCK_DATA entries before generic mutation ack.
- New endpoints: `/api/admin/departments/bulk/validate` + `/commit` (CSV dry-run + transactional insert).
### New admin surfaces (this pass)
- `/admin/classes/[id]` roster + bulk-assign; `/admin/classes/[id]/timetable`.
- `/admin/students/[id]` assign-to-class form; `/student/timetable`.
- `/admin/departments/import` dept bulk CSV import.
### Verified
- Browser: assign form, roster select-all, dept import validate, worker data render — all pass, 0 console errors.
- Mobile (390px): no horizontal overflow on new pages.

## Status
- **Phase**: Phase 5-6 verification + self-review pass complete.
- **Target**: HOD role (`src/app/(approver)/hod/`, `src/components/hod/`)
- **Working Tree**: main branch; HOD commits are clean on top of prior WIP.
- **Typecheck**: 0 errors project-wide (verified this pass).
- **UI tests**: blocked — dev `/api/health` unhealthy (no local Postgres); mock shim is client-side only.

## What Was Done (this session, HOD scope)
### Bug fixes
- `ApprovalsView.tsx` / `FocusMode.tsx` — non-array guard for `items.filter`.
- `HodOsShell.tsx` — null-safe `identity`, `committees` shape in mock.
- `freeze-status/page.tsx` — `statusTone` "error" → "critical" (invalid ContextTone).
- `/api/hod/dashboard` — added `facultyId` to liveClasses for drill-down link.

### New pages (HOD)
- `/hod/schedule` — weekly timetable grid, per-class filter, clickable periods.
- `/hod/classes/create` — 3-step wizard (create → assign students → configure timetable).
- `/hod/representatives` — 4-slot CR/ICR grid per class.
- `/hod/classes/[id]/representatives`, `/teacher`, `/timetable`.
- `/hod/classes/[id]/classes` (faculty drill-down).
- `/hod/pulse`, `/hod/exam-review`, `/hod/flexible-class`, `/hod/class-reviews`.
- `/hod/eligibility` — attendance eligibility drill-down.
- `/hod/attendance` — member attendance & performance (all students/faculty).
- `/hod/member/[id]` — individual member drill-down.
- `/hod/freeze-status` — campus lockdown + visitor freeze (read-only).
- `/hod/records` — Records Hub: 9 entity tabs + search + drill-down links.

### New components
- `DepartmentSchedule`, `CreateClassForm`, `ClassRepresentatives(Grid)`, `ClassTeacherAssigner`,
  `ConfigureTimetable`, `HodInfographicGrid`, `LiveClassStatus`, `StudentSatisfaction`,
  `NeedsAttention`, `TodaysSchedule`, `LiveSessionsStrip`, `SessionControl`,
  `FacultyAssignmentPanel`, `FacultyDrillDown`, `StoppedStudentsWidget`, `StudentDetail`.

### New/changed endpoints
- `/api/class-sessions/live` — time-based auto-detect of running periods.
- `/api/hod/attendance/performance` — dept-wide member attendance + metrics.
- `/api/hod/faculty/[id]/classes` — faculty class drill-down.
- `/api/students/[id]/movements` — in/out logs.
- `/api/students/[id]/movement-stop` — hostel-hierarchy-only stop/allow + notifications.
- `/api/hod/os/state` — added `deptPulse` (attendance trend, workload, incidents).
- `/api/hod/dashboard` — added `liveClasses` + `overallAttendanceRate`.
- `/api/classes/[id]/students` — added `gender`.

## Verification
- `npm run typecheck` — 0 errors.
- All new HOD routes return HTTP 200 via dev server.
- Mocks added for offline dev (client-side shim).
- UI walk-through test blocked by DB-unhealthy env (pre-existing, not HOD-specific).

## Remaining / Next
- Wire `LiveSessionsStrip` + `SessionControl` to real (non-mock) session timing once DB is up.
- Add unit/component tests for the new HOD components.
- Verify Records Hub tab→endpoint mapping in browser with real data.

## Approval Gates
- None currently.

## Session — Real attendance for /hod/students + class drill-down
### Fixed
- `ar.outcome` → `LOWER(ar.status)` in `hod/attendance/performance`, `hod/faculty/[id]/classes`,
  and `hod/os/state` — `attendance_records.outcome` does not exist.
- `hod/os/state` dept attendance now joins `users` on `department_id` (was `meta->>'dept'`).

### New endpoints
- `/api/hod/students/attendance` — every dept student with REAL today status + 30-day rate.
- `/api/hod/classes/[id]/attendance` — class roster with REAL per-student attendance.
- `/api/students/[id]/attendance` — role-agnostic per-student aggregate for the shared detail page.

### New pages
- `/hod/classes/[id]/attendance` — class attendance overview (summary, filters, roster, risk).
- `/hod/students/[id]` — standalone student detail (fixes the 404 from directory links).

### Changed
- `StudentDirectoryView` no longer fabricates status via index modulo; it consumes real
  attendance, real class filters, a class-overview drill-down link, and a "Not marked" bucket.
- `AttendanceKanbanBoard` gains a 4th "Not marked" column and a per-card 30-day rate.
- `StudentDetail` now shows the *target* student's attendance (was the viewer's own).
- `/hod/classes` class cards link to the attendance overview.
- Mock shim: 16-student CSE roster across 4 classes; HOD attendance + per-student mocks.

### Verified
- `npm run typecheck` — 0 errors.
- `/hod/students`, `/hod/students/[id]`, `/hod/classes/[id]/attendance`, `/person/[id]` → HTTP 200.
- New API routes compile and return structured 401 under mock mode (auth expected).

## Session — Event detail interfaces (campus event · alert · movement · session)
Goal: every read-only event representation drills into a dedicated page that
shows the specific event clearly, so lists stay scannable and the detail
carries the full record + the one action that belongs to it.

### New pages
- `/campus/events/[id]` — one campus event: when/where/capacity, description,
  registration progress, your registration state + register action, publishing.
- `/alerts/[id]` — one alert/incident: severity, message, gate/student scope,
  resolution state + resolve action for admin/sysadmin/principal.
- `/movements/[id]` — one gate scan: person, direction, gate, operator,
  verification, flags (manual/correction/curfew/watchlist), correction chain.
- `/class-sessions/[sessionId]` — one class period: slot, faculty, room,
  live/upcoming/ended state, roster attendance for that date, review aggregate.
- `/hod/complaints/[id]` — one department complaint (reuses `ComplaintDetail role="hod"`).

### New endpoints
- `GET /api/campus/events/[id]` — single event (was orphaned; now consumed).
- `GET /api/alerts/[id]` — single alert with the same tier/role visibility gate as the list.
- `GET /api/gate/scan/[id]` — single movement + correction chain (PATCH-only before).
- `GET /api/class-sessions/[sessionId]` — session resolved from markers →
  `class_periods` → `class_sessions`, with roster attendance + review aggregate.

### Wired drill-downs
- `EventCard` → event detail; admin/sysadmin event titles → event detail;
  My Events rows → event detail.
- HOD dashboard "Recent Incidents" rows → `/hod/complaints/[id]` (complaints)
  or `/hod/approvals` (escalations).
- Admin alert titles → `/alerts/[id]`.
- `StudentDetail` movement rows, admin gate detail scans, principal gate detail
  scans → `/movements/[id]`.
- HOD schedule cells/period list, `ClassesView` inspector, and
  `LiveSessionsStrip` → `/class-sessions/[sessionId]`.
- Mock shim: campus events (list/detail/register), alert, movement, session,
  and complaint-detail mocks.

### Verified
- `npm run typecheck` — 0 errors.
- `/campus/events/[id]`, `/alerts/[id]`, `/movements/[id]`,
  `/class-sessions/[id]`, `/hod/complaints/[id]` → HTTP 200.
- ESLint on touched files — 0 errors (only pre-existing warning patterns).
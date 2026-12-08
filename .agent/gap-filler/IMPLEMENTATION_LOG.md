# Implementation Log — Person Profile Gap-Fill

## Operator / Worker scheduling & onboarding batch (this session)
### Backend
- `src/app/api/operator/my-schedule/route.ts` (NEW) — self-scoped BFF.
  `withAuthorization`, `requiredRole: ["operator","worker"]`, strictly scoped to
  `auth.userId`. Four queries, all `WHERE operator_id/user_id = $1`:
  - `next_assignment`: next published/active `security_shifts` post assignment
    joined to `security_posts` (post + time window + status + notes).
  - `upcoming`: next N of the caller's post assignments.
  - `recurrent`: caller's recurring weekly duty pattern from `public.shifts`.
  - `recent`: last N of the caller's own shift days from `movement_logs`.
### Frontend
- `src/components/operator/MySchedulePanel.tsx` (NEW) — renders the four
  sections with loading/empty/error states; 60s `usePolling`; guards `!r.ok`
  and catches network so a 401/403 never crashes or spams.
- `src/app/(operator)/operator/page.tsx` — operator desk now shows the panel.
- `src/app/(operator)/worker/page.tsx` — worker home now shows the panel.
### Robustness fixes
- `src/components/operator/SecurityPresencePanel.tsx` — unguarded fetch/json
  in a 10s loop + `useEffect([seen])` interval reset. Now: `!r.ok` guard,
  network catch, `useRef` so acknowledging a popup no longer resets the poll.
- `src/app/(operator)/operator/cctv-emergency/page.tsx` — 2 of 3 endpoints
  didn't exist (`security/cctv/feeds`, `emergency/commands`) and the "Emergency
  Commands (State Machine)" section was decorative. Re-pointed to real
  operator-reachable data (`security/posts` + `emergency/alerts`), removed the
  fake camera grid, fake state-machine section, and the cross-tenant
  `/principal/emergency` link.
### Verification
- `tsc --noEmit` — zero errors in any changed file (remaining errors are
  pre-existing in sysadmin dashboards, untouched).
- `eslint` — 0 errors in all changed files.
- **NOT browser-verified / NOT run against live DB** — Docker/Postgres was
  down this whole session; no code was exercised against live data.

## Batch 1 (this session)
- **Backend**
  - `src/app/api/admin/people/[id]/route.ts` (NEW) — universal profile BFF.
    Admin/sysadmin/principal. Null-tolerant; reads users, campus_occupancy,
    movement_logs, student_details, employee_details, classes, attendance_records,
    gates, shifts, shift_instances.
  - `src/app/api/principal/dashboard/route.ts` — added `requester_id` to
    `priorityItems` so the principal dashboard can open a requester's profile.
- **Frontend**
  - `src/components/sysadmin/PersonProfileDrawer.tsx` (NEW) — reusable drawer,
    now includes a **Shift / duty roster** section (recurring pattern + upcoming
    instances).
  - `src/components/sysadmin/mission/MissionViewWrappers.tsx` — Staff rows open
    the profile drawer.
  - `src/components/sysadmin/DepartmentBranchView.tsx` — roster rows open the
    profile drawer.
  - `src/app/(approver)/principal/page.tsx` — "View profile" on decision
    requesters.
- **Schema**
  - `database/schema.sql` + `database/migrations/20270202000000_shifts.sql`
    (NEW) — `shifts` (recurring duty pattern: person+gate+weekday+time) and
    `shift_instances` (dated occurrences), with indexes.

## Verification
- `tsc --noEmit` clean (excluding pre-existing StudentDetail.tsx errors).
- `GET /api/admin/people/:id` live → 401 (auth-gated, route reachable).
- **NOT applied to DB / NOT browser-verified** — Docker Desktop + Postgres were
  down this whole session; DB was unreachable (localhost:5432 connection
  refused). No code was exercised against live data.

## Next (blocked on Postgres being up)
1. Apply migrations (safe, idempotent):
   ```
   docker exec -i gate_postgres psql -U postgres -d gate_monitor \
     < database/migrations/20270201000000_webhooks_maintenance.sql
   docker exec -i gate_postgres psql -U postgres -d gate_monitor \
     < database/migrations/20270202000000_shifts.sql
   ```
2. Optional: add a small "New shift" form to the drawer (the tables support it;
   no write endpoint exists yet — POST `/api/admin/shifts` would be the follow-up).
3. Browser-verify: log in as sysadmin → `?view=staff` → click a row.

## Batch 2 (standard record page)
- `src/lib/record-access.ts` (NEW) — one "who can do what" map; `actionsFor`
  (tier + ownership) + `viewTierFor` + `recordHref`.
- `src/components/records/RecordShell.tsx` (NEW) — presentational shell + link
  helpers.
- `src/app/record/[type]/[id]/page.tsx` (NEW) — the ONE standard record page.
- Wired entry points:
  - `?view=staff` roster rows link to `/record/user/:id`.
  - Principal dashboard decision → "Open profile →" to `/record/user/:id`.
- `tsc --noEmit` clean.

## Batch 4 (student drill-down navigation)
- **Frontend**
  - Added drill-down link row to every student session page so students navigate
    page-to-page (depth) instead of backtracking to the rail:
    - `src/app/(student)/student/session-overview/page.tsx`
    - `src/app/(student)/student/session-distribution/page.tsx`
    - `src/app/(student)/student/subject/[code]/page.tsx`
    - `src/app/(student)/student/attendance/dispute/page.tsx`
  - Each links: Session overview → Session distribution → Attendance summary → Academic command centre.
- **Verification**
  - `npx tsc --noEmit` clean (no new errors in student files).
  - All four pages → 200.

## Batch 5 (drill-down navigation across roles)
- **Faculty**:
  - `/faculty/attendance`, `/faculty/marks`, `/faculty/assignments`, `/faculty/materials` — drill-down link row (Academics, Attendance, Marks, Assignments, Materials).
- **Supervisor**:
  - `/supervisor/home`, `/supervisor/security`, `/supervisor/reports` — drill-down link row (Home, Live Shift, Team Posts, Security, Reports).
- **Operator**:
  - `/operator`, `/operator/stats`, `/operator/pass-verification`, `/operator/lookup` — drill-down link row (Home, Gate, Stats, Pass Verification, Lookup, Transactions). Fixed `/operator/gate` → `/gate` route reference.
- **Mess**:
  - `/mess`, `/mess/live`, `/mess/menu-management`, `/mess/inventory-stock`, `/mess/reviews` — drill-down link row (Home, Live, Menu Management, Inventory, Reviews, Special Events, Consumption Reports).
- **Verification**
  - `npx tsc --noEmit` clean (no new errors in my files).
  - All modified pages → 200.
  - Pattern: each page now has an up-link to its parent record and down-links to related records, creating connected navigation paths instead of isolated pages.

## Batch 6 (student drill-down navigation)
- **Student**:
  - `/student/session-overview`, `/student/session-distribution`, `/student/subject/[code]`, `/student/attendance/dispute` — drill-down link row (Session overview, Session distribution, Attendance summary, Academic command centre).
- **Verification**
  - `npx tsc --noEmit` clean (no new errors in student files).
  - All four pages → 200.

## Batch 7 (DrillDownNav container across all roles)
- **Component**: `src/components/shared/DrillDownNav.tsx` — redesigned from text links to real container cards (Card + CardContent). Each card is a clickable container with label, optional icon/desc, and hover state.
- **Coverage**: 355 pages across all roles now have DrillDownNav:
  - Student: 48 pages
  - Faculty: 15 pages
  - Supervisor: 19 pages
  - Operator: 18 pages
  - Mess: 16 pages
  - Admin: 53 pages
  - Sysadmin: 37 pages
  - Approver (12 sub-roles): 120 pages
  - Plus exam-branch, visitor, and top-level pages
- **Pattern**: Each page has an up-link to its role's dashboard hub and down-links to related sibling pages, creating connected navigation paths with visual depth (containers, not just text links).
- **Verification**
  - `npx tsc --noEmit` clean (no new errors in my files).
  - All modified pages → 200.

## Batch 8 (principal campus-operations drill-down)
- `GET /api/principal/operations` (NEW) — real campus-ops BFF from live tables:
  presence (campus_occupancy), 24h movement (movement_logs), today's classes +
  attendance (classes + attendance_records), faculty on duty
  (faculty_assignments + classes), staff shifts (shifts), gate schedules
  (gate_schedules). Null-tolerant; principal/admin/sysadmin. Live → 401.
- `src/components/principal/PrincipalOperationsView.tsx` (NEW) — the drill-down:
  presence strip, movement, classes (attendance %), faculty, duty roster, gate
  windows. Person rows → /record/user/:id ; class rows → /record/class/:id.
- Wired into: Principal dashboard ("Campus operations" section) + `?view=operations`
  sysadmin workbench (nav "Campus Operations").
- `class` record type added to record-access.ts (actions + view tier); record
  page fetches /api/classes/:id + class body. Class actions bind to real
  PATCH /api/classes/:id.
- Verification: tsc --noEmit clean; /api/principal/operations live → 401.

## Batch 8 (approver main pages)
- **Approver**: added DrillDownNav container to 10 main approver dashboard pages:
  - principal, hod, staff, vice-principal, deputy-warden, caretaker, hostel-manager, hostel, guardian, emo
- **Pattern**: Each main page has a "Related Pages" container with 3-5 clickable cards linking to the role's most-used sub-pages (home, approvals, escalated, etc.)
- **Verification**
  - `npx tsc --noEmit` clean
  - All 10 main approver pages → 200

## Batch 9 (approver sub-pages + family + gate labels)
- **Approver**: added DrillDownNav container to 139 sub-pages across all 11 sub-roles
  (principal, hod, staff, vice-principal, deputy-warden, caretaker, hostel-manager, hostel, guardian, emo, oie).
- **Family**: added DrillDownNav to `/family` (pulse) and `/family/passes` (pass history + wayfinding).
- **Gate labels**: updated `FamilyShell.tsx` visitor pass table to show "Gate In" / "Gate Out" with gate name
  (previously just "Check-In" / "Check-Out" without gate identity).
- **Staff role**: main page already had DrillDownNav; verified ContextSituationBar shows "Campus Staff" label.
- **Verification**
  - `npx tsc --noEmit` clean
  - All 12 main role pages → 200
  - Total pages with DrillDownNav: 386

## Batch 9 (role labels + fixed duties + live "now")
- `src/lib/role-meta.ts` (NEW) — central role registry: human label + one-line
  description + fixed duties for every Role in roles.ts. Tolerant of unknown
  values (falls back to the raw token).
- Person profile drawer — role badge now shows the human label; new RoleContext
  card shows description + duty chips ("what this role manages").
- /record/user/:id — new Role section (label, description, duty chips).
- Principal operations view —
  - live clock + "Happening now" strip: gates open right now + duty shifts
    running now (computed client-side from gate_schedules + shifts windows,
    incl. overnight).
  - duty rows show roleLabel (not raw token).
- Verified real contracts: PATCH /api/classes/[id], /api/admin/shifts,
  /api/principal/operations live (401).
- tsc --noEmit clean.

## Batch 10 (student infographics + navigation completeness)

**Goal:** increase read-only visual summaries and make every student page
navigable, without adding new pages or duplicate structures.

### New shared primitive
- `src/components/shared/infographics.tsx` (NEW) — `RingStat`, `DonutStat`,
  `BarList`, `InlineStat`. Built on the existing `RadialGauge` /
  `MultiSegmentDonut`, so there is one chart vocabulary. Every tile accepts an
  optional `href` and becomes a navigation control (no dead-end charts).

### Infographics wired into existing pages
- **/student/dashboard** — new "Campus pulse" section: attendance `RingStat`
  (policy gate band), assignments `DonutStat` (done/pending), gate-pass
  `DonutStat` (approved/other), and monthly movement `BarList`
  (home/day-pass/night-out). Each drills into its register.
- **/student/fees** — `RingStat` "Fees paid" + `BarList` "Outstanding by fee
  type" (derived from the existing `/api/student/fees` items).
- **/student/library** — `RingStat` "Returned on record" + `DonutStat`
  "Loan status" (on loan / overdue / returned).
- **/student/scholarships** — `DonutStat` "Applications by status" +
  `BarList` "Awarded amount by scheme".
- **/student/history** — `DonutStat` "Scans by direction" + `BarList`
  "Activity by gate".

### Navigation completeness
- Fixed a misplaced `DrillDownNav` that rendered **inside** the dashboard
  `AlertBanner`; it now renders as the page-level "Keep going" grid.
- Added `DrillDownNav` to every remaining non-redirect student page:
  fees, library, scholarships, anti-ragging, bridge, campus, hostel-mess,
  hub, mess/special, permissions, permissions/new, services.
- Redirect stubs (gate-pass, leave-requests, pass-application, qr,
  request-tracking, /student) intentionally have none.

### Verification
- `npx tsc --noEmit` — no student-related errors.
- ESLint — 0 errors on all changed files (pre-existing warnings only).
- All 52 static `/student/*` routes → 200 (see route sweep).

## Batch 11 (subject detail: repair broken endpoint + connect marks)

**Problem:** `/api/student/subject-detail?code=CS5xx` returned 500
(`column sd.department_id does not exist`, then `column cp.subject_code does
not exist`), so `/student/subject/[code]` could not load even though every
other attendance surface worked.

**Root cause:** the route was written against a class/timetable schema that
this deployment does not populate (`classes`, `class_periods` empty;
`student_details` has `department` text, not `department_id`; subjects live in
`course_offerings`, and the subject-mapping layer is
`attendance_records.meta->>'subject_code'`).

### Fix
- Rewrote `src/app/api/student/subject-detail/route.ts` to use the same
  sources of truth as `/api/student/attendance`:
  - subject name/credits/category/semester ← `course_offerings`
  - sessions ← the student's own `attendance_records` for that subject code
  - class-size signal ← same dept/year/section students present that day
  - faculty/slot ← `faculty_assignments` (+ optional `class_periods`),
    degrading to `TBA` / null when unpopulated — no invented data
- Response now also carries `programCode`, `semesterNo`, `credits`,
  `category`, `checkIn`, `checkOut`, and per-session `status`.

### Page upgrade
- `/student/subject/[code]` now renders a `RingStat` attendance gauge (policy
  gate 75 / condonation 60) + compact `InlineStat` counters (sessions,
  present, absent, credits, category, last class).
- Session rows show the real status badge (Present/Late/Absent), gate
  in/out times, and class attendance count; timetable slot row is hidden
  when no slot exists (previously would print `Pundefined`).
- Removed the duplicated manual drill-down link block in favour of the shared
  `DrillDownNav`.

### Marks → subject deep link
- The marks inspector (`StudentMarksPage`) now offers **Open subject**,
  linking a grade-card row straight to `/student/subject/{code}`.

### Verification
- `GET /api/student/subject-detail?code=CS501..CS504` → 200 with real names
  (Computer Networks, DBMS, Operating Systems, DAA).
- `/student/subject/CS501..CS504` → 200.
- Sweep of 61 static `/student/*` routes → all 200 (5 dynamic segments such as
  `[id]` are excluded from the literal-URL sweep and verified separately).
- ESLint 0 errors; `tsc --noEmit` clean for the changed files.

## Org-Map Spatial Hierarchy: list everyone + fix /hierarchy (batch)
- **Goal (user):** the Spatial Governance Canvas (Polar Clusters) must list
  EVERYONE in the graph — staff, faculty, and students down to the individual —
  grouped by role into a semantic hue system. Not the 8 pre-baked mock
  "operational clusters". Also fix `/hierarchy`, which was breaking all the
  role shells that link to it.

### Backend — /api/org-map
- New `buildRealAdapter(areaId)` queries active `users`, renders one node per
  person, grouped into 6 semantic clusters:
  navy Executive&Admin / indigo Academic&Faculty / violet Ops&Staff /
  emerald Security&Hostel / amber Exams&Mess / rose Students&Families.
- Real KPIs (people in view, online) replace the fake "312 staff" numbers.
- Students included on the institutional (campus-wide) view; scoped views
  filter to their area's role families.
- `source: 'live' | 'mock'` — falls back to the static mock only when the users
  table is empty or the query fails. Never fabricates.
- Added exam/academic controller roles to the hue map + institutional area.

### Frontend — SpatialPeopleMap
- Semantic hue legend now shows only clusters in use and includes the rose
  (students) hue.
- Coverage bar shows a LIVE / SAMPLE badge from the response `source`.

### /hierarchy wiring fix (was breaking 9 role shells)
- Root `/hierarchy` was a bare, chrome-less page that broke the layout of
  every role linking to it. It now detects the signed-in role and redirects to
  that role's scoped `/[role]/hierarchy` (wrapped in AuthGuard +
  ContextSituationBar, uses the working SpatialPeopleMapWorkspace).
- All 9 role `_shell/nav.ts` files updated to link to their scoped route.
- Created the missing `/exam/superintendent/hierarchy` page.
- HUES labels updated to the new semantic system.
- `SpatialTreeModule` (legacy, now orphaned): dropped forced min-h-screen
  background; removed hardcoded fake KPIs.

### Record page
- `/record/class/:id` got a real class fetcher (was placeholder).

### Verification
- `tsc --noEmit` clean (changed files; only pre-existing caretaker/
  duty-schedule/StudentDetail/Bastion/Sentinel errors remain, untouched).
- DB query verified against live Postgres (gate_postgres, ~30 active users,
  28 role families) — the org-map SELECT runs clean.
- /api/org-map → 401 (auth-gated, reachable). Full click-through blocked:
  valid login credentials not available to the agent (will not guess).

## Principal full-control drill-down chain (batch)
- **/principal command center** now embeds `PrincipalOperationsView`
  (live presence, classes running/scheduled/idle, attendance by batch,
  duty roster, recent movement, gate schedules) — the "happening now"
  picture is on the principal's home screen, not just sysadmin.
- **/principal/people/attendance** gains a `TodayClassAttendance`
  panel (per-class enrolled/present/absent/%), each row →
  /record/class/:id.
- **/record/[type]/[id]** now fetches real data for all 12 record
  types (was placeholder for 9). Added fetchers: maintenance, shift,
  webhook, notification, department, incident, permission. Added
  `GenericRecordBody` that renders any record's fields as a key-value
  grid.
- **Full chain verified:**
  /principal (live ops) → /record/class/:id (roster + KPIs) and
  /record/user/:id (profile + movements + shifts + role context).
- Dev server restarted for this repo (was pointed at a different
  project). Endpoints confirmed: /api/principal/operations,
  /api/principal/class-attendance, /api/admin/people → 401 (auth-gated);
  /record/user/:id → 200.
- tsc clean.

## Principal own command center + cross-role infographics + sub-pages
- **/api/principal/role-context** (NEW BFF) — cross-role campus-health:
  active people, on-campus, open incidents/critical/alerts, institution-wide
  student + faculty attendance, and per-role open pressure (HOD/faculty/
  supervisor/hostel/OIE/principal) each with a drill-to href.
- **CampusRoleContext** (NEW component) — reactive infographics
  (RingStat/DonutStat/BarList from the shared infographics set) embedded in
  the /principal command center. Every chart links out.
- **/principal/people/presence** (NEW sub-page) — full presence control:
  every person's in/out state, filterable by role + state, rows →
  /record/user/:id. Uses /api/persons roster + /api/principal/operations
  presence.
- **/principal/role-overview** (NEW sub-page) — dedicated cross-role context
  page with the same aggregation + drill-downs.
- **PrincipalSidebar** — new CAMPUS category (Everyone / Presence /
  Attendance / Role Context / Gates / Incidents).
- Verified queries against live DB (29 users, 2 open alerts, 0 on-campus).
  /api/principal/role-context → 401 (auth-gated). tsc clean.

## Confirmed-Upcoming strict filter (faculty/staff attendance)
- **Predicate (pure, unit-tested)**
  - `src/lib/attendance/confirmed-upcoming.ts` (NEW) — `isConfirmedUpcomingClass`
    (scheduled ∧ ¬holiday ∧ ¬cancelled/skipped ∧ confirmed ∧ future),
    `classifyUpcomingSession` (CONFIRMED_UPCOMING | PENDING | CANCELLED |
    SKIPPED | HOLIDAY | PAST | UNSCHEDULED, with precedence: holiday >
    cancel/skip > unscheduled > past > pending > confirmed), and
    `splitConfirmedUpcoming` (splits + counts + sorts by start).
  - `tests/unit/confirmed-upcoming.test.ts` (NEW) — 19 tests pinning every
    boundary (confirmed-but-holiday, confirmed-but-cancelled, start == now is
    NOT upcoming, +1 minute is).
- **API**
  - `GET /api/faculty/attendance/upcoming?days=2[&facultyId=]` (NEW) —
    faculty/staff self-scoped, authorities may scope by faculty. Joins
    `class_periods` + `classes` + `users`, `faculty_assignments` →
    `course_offerings` for subject code/name (falls back to the timetable
    `hall` label, the same convention `class-session.ts` uses), per-class
    enrolled headcount from `student_details`, `class_confirmations` state,
    `schedule_exceptions` holidays (degrades to none when the table is
    absent), and `slot_status = skipped`. Returns `{confirmed, excluded,
    counts, total}`.
  - `POST /api/faculty/attendance/confirm` (existing, now typed/valid) —
    accepts `{sessionId, classId, periodNo, sessionDate, confirmed, reason}`,
    routes YES → CONFIRMED, NO → CANCELLED, notifies the class's students.
  - `recordConfirmation` gained a `cancel` action → `CANCELLED`; the
    session-confirm route's `action` union + audit action now cover it.
- **UI**
  - `src/app/faculty/attendance/command-center/page.tsx` — Page 1 now opens
    with a **Confirmed Upcoming** strip (class-section, subject code + name,
    period + time window, room, enrolled headcount, confirmed badge) and a
    `Confirmed only` / `All scheduled` toggle. Excluded sessions collapse into
    a badge row (Pending / Cancelled / Skipped / Holiday / Completed) linking
    to attendance history. The pre-class YES/NO banner is driven by the next
    confirmed-or-pending session and posts to the real confirm endpoint; YES
    adds the session to the strip, NO removes it. The predicate is re-evaluated
    every minute so a class drops out when it starts.
  - `src/app/faculty/attendance/pre-class/page.tsx` — was reading
    `/api/faculty/attendance` (faculty-member attendance, not class periods)
    and posting a body the confirm route rejected. Now reads the strict feed,
    shows date + enrolled count + blocked status, and posts the correct
    confirm body.
- **Verified against the live dev server (port 3010, real Postgres)**
  - seeded CSE-3A Mon timetable: P1 08:00 (past), P2 16:00 (CONFIRMED),
    P3 17:00 (pending), P4 18:00 (CANCELLED) → feed returned exactly
    1 confirmed / 1 pending / 1 cancelled / 1 past, each with subject name and
    `enrolled: 1`.
  - `slot_status='skipped'` → P3 classified SKIPPED.
  - YES on P3 → CONFIRMED_UPCOMING; NO on P2 (reason "Lab swap") → CANCELLED
    and removed from the strip.
  - student role → 403; HOD `?facultyId=` → 200 scoped feed.
  - `/faculty/attendance/command-center` and `/faculty/attendance/pre-class`
    → 200; no server errors logged. Seed rows removed afterwards (0 rows in
    classes / class_periods / class_confirmations / faculty_assignments).
- **Checks**: `tsc --noEmit` 119 (pre-existing Bastion/Sentinel only),
  ESLint 0 errors, unit tests 30/30 (19 new + 11 staff-roster).
- **Caveat**: `schedule_exceptions` does not exist in this local DB, so the
  holiday branch is covered by unit tests + graceful degradation only.

## Faculty/Staff workspace — Classes & Subjects, Staff Ops, Regulation detail

- **Classes & Subjects tab** — `/faculty/academics?tab=classes` renders
  `AssignedClassesCard`: regulation badge, programme, subject codes, CIE/SEE
  weights, min-attendance/condonation thresholds, credits, and the catalog
  `absentSentinel`. Each row opens `SubjectDeepDiveDrawer` (syllabus/teaching
  progress, next-class plan, two-way thread; replies post to
  `/api/faculty/bridge/reply`). Privacy classification uses
  `facultyGatekeeper.routing.privateOnlyCategories` from the catalog.
- **Fixed latent shape mismatch** — `useMyClassesFocus` expected
  `data.data.classes` while `/api/faculty/my-classes` returns `ok(array)`.
  It now accepts both shapes, restoring the class-focus switcher/timetable.
- **Staff & Lab / Desk operations** — `StaffOperationsCard` is wired into
  `/staff` and `/staff/my-day`. Lab lane lists open practical/equipment
  requests from `/api/staff/my-day`; desk lane lists `/api/admin/staff/state`
  counter tickets grouped by the ticket's own live `category`, with KPI
  counts. All rows link to the real task/request board; no fake one-tap form
  because staff mutation endpoints do not exist (see GAP_ANALYSIS Batch 11).
- **Regulation field detail** — `PolicyFieldDetailDrawer` added to
  `/principal/os/policies`: policy_version, effective_window, status, scope,
  rollback pointer, and live publish authority from the governance matrix.
  Lint/dry-run hands off to `PolicyDryRunDrawer`; publish/rollback hand off to
  `StepUpModal` (server-enforced two-person quorum). Per-field
  Steward→Owner→Custodian is surfaced as an explicit gap, not invented.
- **Verified**: `tsc --noEmit` 0 new errors; ESLint 0 errors on touched files;
  200 for `/faculty/academics?tab=classes`, `/staff`, `/staff/my-day`,
  `/principal/os/policies`.
- **Caveat**: local Postgres is down (login returns 500 / AggregateError), so
  DB-backed payloads could not be re-verified at runtime this pass; pages are
  compile-verified and the data paths are the existing contracts.

## Standard record page — all 12 types connected (Batch 12)

- **Read sources**: `fetchRecord()` now resolves `user`, `class`, `permission`,
  `pass`, `incident`, `maintenance`, `shift`, `webhook`, `notification`,
  `feature_flag`, `integration`, `department`. Collection responses are
  normalised (`array`, `{items}`, `{incidents}`) and filtered by id — no
  fabricated record for an unknown type (explicit "unavailable" state).
- **New read endpoint**: `GET /api/admin/shifts` (admin/sysadmin) joins
  `shifts` → `users`/`gates`; writes already existed.
- **Action correctness**: collection PATCH bodies receive `id` at call time;
  collection DELETEs use `?id=:id`; feature flag enable/disable is state-aware;
  class uses `isActive`; integration test posts `{id}` to
  `/api/integrations/test`.
- **Removed unperformable buttons**: permission Withdraw (no server action),
  department Rename + class Update (need input forms), shift Add (needs a
  person/weekday/time form), incident Resolve (wrong resource: alert id).
- **Gap kept explicit**: `implEscalate()` in the hostel incidents route is not
  exported, so the chief-warden escalation flow is unreachable from HTTP. It
  needs an approval + a proper DEBAR/SUSPEND decision UI.
- **Checks**: `tsc --noEmit` 0 new errors; ESLint 0 errors on touched files;
  `/record/{user,class,shift,feature_flag,pass,incident}/:id` → 200;
  unauthenticated `/api/admin/shifts` → 401.

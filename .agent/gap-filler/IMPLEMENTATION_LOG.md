# Implementation Log — Person Profile Gap-Fill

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

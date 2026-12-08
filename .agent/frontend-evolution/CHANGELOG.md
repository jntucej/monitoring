# CHANGELOG

## Batch 1 — Faculty academic drill-down (2026-12-05)

### Added
- `src/components/shared/Breadcrumbs.tsx` — shared context trail.
- `src/hooks/useUrlState.ts` — URL-as-state for one filter key.
- `src/app/faculty/marks/student/[studentId]/page.tsx` — student mark history.
- `src/app/faculty/mentees/[studentId]/page.tsx` — mentee advising summary.

### Changed
- `src/app/faculty/marks/page.tsx` — breadcrumbs; student rows link to detail with exam window in URL.
- `src/app/faculty/mentees/page.tsx` — breadcrumbs; mentee rows link to detail.
- `src/app/faculty/assignments/page.tsx` — `status` filter in URL; breadcrumbs; Suspense.
- `src/app/faculty/materials/page.tsx` — `class` filter in URL; breadcrumbs; Suspense.
- `src/app/faculty/internal-exams/page.tsx` — breadcrumbs.
- `src/app/faculty/attendance/page.tsx` — breadcrumbs; `<a>`→`Link`.
- `src/app/faculty/attendance/live/page.tsx` — breadcrumbs.
- `src/app/faculty/attendance/live/[id]/page.tsx` — breadcrumbs.

### Verification
- `npm run typecheck`: 0 new errors.
- `npx eslint` (touched files): 0 errors.
- Routes 200 incl. deep links `/faculty/marks/student/s1?...`, `/faculty/mentees/s1`, `?status=`, `?class=`.
- Browser spot-check: marks detail and mentee detail render with correct context; 0 console errors.

### Gates
- No backend/API/DB/RBAC changes.
## Batch 2 — Today's period drill-down (2026-12-05)

### Added
- `src/app/faculty/periods/[periodNo]/page.tsx` — period detail: time, hall, subjects, roster, today present/absent, quick actions.

### Changed
- `src/components/faculty/FacultyDashboardShell.tsx` — Today's periods rows are links (chevron affordance).
- `src/app/faculty/attendance/live/page.tsx` — honors `classId` + `periodNo` from URL; Suspense.
- `src/app/faculty/marks/page.tsx` — honors `classId` from URL; Suspense.

### Verification
- `npm run typecheck`: 0 new errors.
- ESLint: 0 errors.
- 200: `/faculty`, `/faculty/periods/1?classId=...`, live + marks deep links.

## Batch 3 — Completion workflow + timetable + record drill-downs (2026-12-05)

### Added
- `src/app/faculty/assignments/[assignmentId]/page.tsx` — assignment detail:
  full metadata, derived status, and the completion workflow using the real
  `confirm-complete` report ("who's out?", "mark pending as absent") +
  per-student grading (`grade/[studentId]`).
- `src/components/faculty/MyTimetableCard.tsx` — the assigned classes' weekly
  timetable, sourced from `/api/faculty/state` schedule, scoped to
  `/api/faculty/my-classes`; each period links to `/faculty/periods/:n`.
- `src/lib/utils.ts` `postJson` — shared auth-POST helper (canonical envelope,
  thrown `error.message`).

### Changed
- `/faculty/assignments` — rows link into detail; `?status=` + `?class=` URL
  filters; class dropdown.
- `/faculty/profile` — assignment-history class labels link to
  `/faculty/assignments?class=<classId>` (the stored `assignments` list is
  faculty class-assignments, not submission records; linked to the real
  detail).
- `/faculty/schedule` — new "My classes' timetable" card.
- `src/lib/faculty-nav.ts` — merge now dedupes on `key` + `href` so catalog
  and registry rows don't double-render.
- `src/app/faculty/marks/page.tsx` — uses shared `postJson` (removed local
  duplicate).

### Verification
- `npm run typecheck`: 0 new errors.
- ESLint touched files: 0 errors.
- 200: `/faculty/assignments`, `/faculty/assignments/:id`, `/faculty/schedule`,
  `/faculty/profile`, `/faculty/marks?classId=...`.

### Gaps
- Per-student submissions (marks/feedback) for SUBMITTED assignments need a
  `GET /api/assignments/:id/submissions` (GAP-01). Detail currently drives
  the pending/absent list via `confirm-complete` + `grade/[studentId]`.

## Batch 4 — Take-attendance dashboard + endpoint (2026-12-05)

### Added
- `src/app/api/faculty/attendance/take/route.ts` — POST bulk-record today's
  attendance for a class (scope-guarded, one-row-per-day upsert by
  `dedupe_key = personId-YYYY-MM-DD`).
- `src/app/faculty/attendance/take/page.tsx` — the simple dashboard:
  pick class → pick period (auto time window from timetable) → roster with
  roll numbers → flip present/absent/late → "All present" / "All absent"
  bulk → "Take attendance" save.

### Changed
- `src/app/faculty/attendance/page.tsx` — "Take attendance" CTA alongside
  the live-session button.
- `src/app/faculty/periods/[periodNo]/page.tsx` — "Take attendance" quick
  action.
- `src/lib/faculty-nav.ts` + `faculty_gatekeeper_seed.sql` — registered
  `/faculty/attendance/take` in the nav (catalog + registry).

### Verified
- `npm run typecheck`: 0 new errors.
- 200: `/faculty/attendance/take`, `/faculty/attendance/take?classId=…`,
  `/faculty/attendance`, `/faculty/periods/1?classId=…`.
- Browser: roster renders 8 students with roll numbers; Present/Late/Absent
  toggles work; "All present" bulk-fills; "Take attendance" disabled until
  every student is marked.
- `POST /api/faculty/attendance/take`: 401 without a token (auth enforced);
  403 when the caller is not assigned to the class.

## Batch 5 — Consolidate academics + drill-downs (2026-12-05)

### Added
- `src/app/faculty/academics/page.tsx` — single "Academics" tabbed workspace
  (Mentees / Bridge / Evaluations / Internal Exams), URL-backed `?tab=`.
- 4 panel components extracted from the standalone route pages:
  - `src/components/faculty/MenteesPanel.tsx`
  - `src/components/faculty/BridgePanel.tsx`
  - `src/components/faculty/EvaluationsPanel.tsx`
  - `src/components/faculty/InternalExamsPanel.tsx`
- `MyTimetableCard` now accepts `focusClassId` so `/faculty/schedule?class=`
  scopes to a single assigned class's timetable.

### Changed
- Legacy routes `/faculty/mentees`, `/faculty/bridge`, `/faculty/evaluations`,
  `/faculty/internal-exams` are now redirect-only → `/faculty/academics?tab=…`.
- `src/lib/faculty-nav.ts` — 4 nav items collapsed into 1 (`Academics`);
  `attendance-take` added to the registry.
- `database/seeds/faculty_gatekeeper_seed.sql` — 4 nav rows retargeted to
  `/faculty/academics?tab=…`.
- `/faculty/profile` "What I teach" rows link to that class's schedule +
  assignments; assignment-history rows link to `/faculty/assignments?class=…`.
- `/faculty/schedule` — Suspense + `?class=` URL state driving the
  `MyTimetableCard` focus.

### Verified
- `npm run typecheck`: 0 new errors.
- ESLint touched files: 0 errors.
- 200: `/faculty/academics`, `?tab=bridge|evaluations|internal`,
  `/faculty/schedule?class=…`, `/faculty/profile`, `/faculty/assignments`.
- Browser: internal-exams tab renders with real data (CSE-3A/3B/ECE-4A).
- Legacy routes 200 via `redirect()` (client-side navigation to academics).

### Note
- `fetchShim.ts` has pre-existing `MOCK_CAMPUS_EVENTS` errors from another
  agent's concurrent edit; out of scope here.

### Batch 11 — Faculty/Staff workspace + regulation detail
- `/faculty/academics?tab=classes` — `AssignedClassesCard` (config-driven
  section list) + `SubjectDeepDiveDrawer` (syllabus, next class, thread).
- `/staff`, `/staff/my-day` — `StaffOperationsCard` lab/desk lanes from
  `/api/staff/my-day` + `/api/admin/staff/state`.
- `/principal/os/policies` — `PolicyFieldDetailDrawer` (version, effective
  window, scope, rollback, publish authority) feeding the existing
  dry-run → StepUp publish flow.
- Fixed `useMyClassesFocus` response-shape mismatch.

### Batch 12 — Standard record page: every type wired
- `src/lib/record-access.ts`
  - `viewTierFor()` floors now mirror each BFF's read authorization
    (admin-only types = 95, incident = 65, class = 45, pass = self-scoped).
  - Action endpoints corrected: collection DELETEs use `?id=:id`; class
    activate/deactivate send camelCase `isActive`; feature-flag enable/disable
    gated on the record's current state; integration "Test" points at
    `/api/integrations/test` (id in body).
  - Dropped blind actions that could never succeed (permission Withdraw,
    department Rename, class Update, shift Add, incident Resolve).
- `src/app/record/[type]/[id]/page.tsx`
  - Fetchers added/normalised for all 12 types: pass (passes → permissions
    fallback), incident (`{incidents}`), integration, feature flag
    (`{items}`), notification (admin feed → own feed fallback), shift (new
    list GET), plus response-shape fixes for webhook/department.
  - `run()` merges the target `id` into the JSON body for collection
    PATCH/DELETE actions.
  - Honest unavailable state (no fabricated placeholder / "connected source
    pending").
- `src/app/api/admin/shifts/route.ts` — added `GET` (admin/sysadmin) listing
  shifts joined to user + gate so the shift record has a real source.
- Docs: `.agent/gap-filler/WORKFLOW_COMPLETION.md` source table + corrected
  action wiring + gaps (incident escalation handler still unexported).
- Verified: `tsc --noEmit` 0 new errors, ESLint 0 on touched files, 200 for
  `/record/{user,class,shift,feature_flag,pass,incident}/…`; unauthenticated
  `GET /api/admin/shifts` → 401 (auth chain intact).

# Decisions — Student Role Pass

## D-01: New dashboard built on `/api/hub/student` BFF, not `/api/student/state`
- **Decision**: `src/app/(student)/student/dashboard/page.tsx` fetches `/api/hub/student` (a single BFF call returning profile + attendance + recent passes + assignments + active lockdowns + partialErrors) and reads `/api/config/catalog` only for institutional thresholds.
- **Rationale**: the BFF already collapses 5–8 separate loaders into one call (the repo's own `hub` page used this pattern); the dashboard stays fast and the "no data" states come from a single source. Institutional thresholds (e.g., `examEligibility.eligibleMinPct`) come from the catalog, never hardcoded — consistent with the repo's zero-hardcoding rule.
- **Consequence**: the legacy `StudentDashboardShell` (built on `/api/student/state`) is now unused.

## D-02: No hardcoded institutional rules
- **Decision**: every threshold/rule on the dashboard is read from the catalog or the BFF payload. Widgets render an explicit "no data" state instead of seeded defaults.
- **Rationale**: matches the repo's explicit `zero-hardcoding` / "no fabricated values" rule in the API layer.

## D-03: `profile-security/pass-qr` is catalog-driven
- **Decision**: the pass-application links only appear when the catalog registers `outing_pass` / `leave_request` in `formSchemas`; the ticket list reads `/api/permissions`; the QR payload is shown only when present.
- **Rationale**: no fabricated form keys or QR codes; consistent with the schema-driven form convention already used by `SchemaFormDrawer`.

## D-04: Layout cleanup minimal
- **Decision**: removed only the dead `NavContext` import from `src/app/(student)/student/layout.tsx`; did **not** restructure the nav manifest or shell.
- **Rationale**: smallest-change principle — the layout already works; the task was "fresh frontend" for the student surface, not a shell rewrite.

## D-05: Mock-mode auth fix left gated
- **Decision**: the `/api/auth/session` mock behavior (returns admin regardless of who logged in) was identified as the blocker for using the student UI in pure mock mode, but it is an **authentication** change — an explicit approval gate. No code written for it.
- **Rationale**: "Change authentication, authorization, RBAC policy, or session security" requires explicit user approval per the authority model.

## D-06 (FAC): Class/subject focus is a single-context provider, not per-widget state
- **Decision**: a new `FacultyFocusContext` owns the focused class + subject + the full
  `focusOptions`/`subjectCodes` list. The `ClassFocusSwitcher` is the sole writer; the
  three new widgets (`NextTopicCard`, `StudentInterestsCard`, `StudyMaterialsCard`) are
  read-only consumers via `useFacultyFocus()`. Default focus = first class + first subject.
- **Rationale**: the request centers on the "multiple subjects × multiple classes" model.
  A single shared context (a) keeps the switcher from remounting the widgets on every
  click, (b) gives every widget one coherent "which class/subject am I looking at" answer,
  and (c) degrades to "all" when the scope is empty instead of crashing. Options come
  from `/api/faculty/my-classes` (`subjectCodes` per class) — the existing multi-subject
  teaching model, so no new backend concept is invented.
- **Consequence**: `FacultyDashboardShell` wraps its body in `FacultyFocusProvider` and
  gained a "My Focus" tab. The provider defaults to `useMyClassesFocus()` options.

## D-07 (FAC): "Next topic I'll teach" is derived, not fabricated
- **Decision**: `NextTopicCard`'s planned-topic field is the most-recent study-material
  for the focused class + subject (by `created_at DESC`); when none exists it renders an
  explicit empty state with a CTA, and `StudentInterestsCard`'s "next topic to teach" is
  the highest-strength open knowledge gap. No topic is invented when data is absent.
- **Rationale**: the zero-hardcoding / "no fabricated values" rule. The only write path is
  the already-present `POST /api/faculty/study-materials` (auth + CSRF gated), so the
  upload/manage flow reuses real endpoints rather than adding a fake one.
- **Consequence**: all three new widgets are read-mostly; the single mutation (Plan a
  topic / Upload) posts to the existing study-materials endpoint.

## D-11 (FAC): Remove the dead admin faculty API stubs
- **Decision**: deleted `src/app/api/admin/faculty-assignments/route.ts` and
  `src/app/api/admin/faculty/route.ts` — both were hardcoded `NextResponse.json`
  stubs (fake "Primary/Secondary Record" items, no `withAuthorization`, no DB,
  no role gate). No client code referenced either API route; the admin +
  sysadmin **pages** call the real `/api/faculty-assignments` (the authority
  endpoint, guarded to hod/admin/sysadmin + HOD dept-scoped) and `/api/faculty`
  / `/api/persons/[id]` for the roster.
- **Rationale**: a fake, unauthenticated route is a security-adjacent foot-gun
  and a "no fake completeness" violation (it looks like a working endpoint).
  Verified orphaned via `grep -rn "/api/admin/faculty-assignments"` (no
  `fetch(...)` of the route; only the page URL + a mock key).
- **Consequence**: one fewer fake surface; the real authority model (D-09) is
  now the only path. No behavior change for any UI.

## D-09 (FAC): How a faculty is assigned (the assignment model)
- **Decision / documented**: a faculty member is a `users` row with `role='faculty'`
  (created via the admin/sysadmin persons + user-creation flow). Their teaching
  scope is two distinct mechanisms:
  1. **Class teacher** — `classes.class_teacher_id` points at one faculty user.
     This is "the" teacher of a section.
  2. **Subject / assistant** — `faculty_assignments` rows (one per
     class + subject + role `subject_faculty` | `assistant`), created/deleted
     through `POST`/`DELETE /api/faculty-assignments` (UI:
     `/admin/faculty-assignments`, `/sysadmin/faculty-assignments`),
     HOD- or admin-scoped.
  - **Rationale**: this is the existing schema, not something I invented. The
    multi-subject teaching load is the *union* of the faculty's
    `class_teacher_id` classes + their active `faculty_assignments` subject
    rows — exactly what `/api/faculty/my-classes` and the new
    `/api/faculty/profile` compute.
- **Consequence**: to add a new faculty: (a) create the person (`role='faculty'`),
  (b) set `class_teacher_id` for their section, (c) `POST /api/faculty-assignments`
  for each subject they teach in each class. No new migration needed.

## D-10 (FAC): Self-facing profile is a single BFF call
- **Decision**: `/api/faculty/profile` aggregates identity (users +
  employee_details), teaching load (classes + faculty_assignments, the SAME
  source as `/api/faculty/my-classes`), assignment history, and read-only
  achievement aggregates (review ratings, mentees, closed knowledge clusters,
  published study-materials) in one call. Self-scoped server-side to the
  caller's userId; a missing table degrades to "no data", never a 500 or a
  fabricated value.
- **Rationale**: the repo's established BFF pattern (mirrors `/api/faculty/state`,
  `/api/hub/student`). Achievements are real aggregates over existing tables
  (class_session_reviews, faculty_assignments, class_knowledge_clusters,
  study_materials) — no new "achievement" table invented.
- **Consequence**: the page (`/faculty/profile`) is a thin renderer over one
  endpoint; mock lives in `FACULTY_PROFILE_MOCK`.

## D-08 (FAC): Faculty mock corpus mirrors student mock pattern
- **Decision**: faculty fixtures live in `src/lib/mock/facultyData.ts` as 5 keyed objects
  (`FACULTY_GATEKEEPER_MOCK`, `FACULTY_CATALOG_MOCK`, `FACULTY_MY_CLASSES_MOCK`,
  `FACULTY_STUDY_MATERIALS_MOCK`, `FACULTY_REVIEWS_MOCK`) spread into `MOCK_DATA`, exactly
  like `STUDENT_MOCK`.
- **Rationale**: consistency with the established mock layer (STU-04 / STU-13); keeps each
  role's corpus inspectable in one file and deterministic (fixed counts, 1 at-risk mentee,
  2 knowledge gaps, 1 LOCKED + 1 OPEN register lock).
- **Consequence**: mock mode now renders every faculty page (dashboard + 6 subpages + the
  new focus widgets) with no backend.

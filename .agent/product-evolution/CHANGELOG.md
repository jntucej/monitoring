# Changelog — Student Role Pass

## Attendance Command Center (Rewritten w/ Prototype) — 2026-12-06
### Files changed
- **NEW** `src/components/shared/AttendanceCharts.tsx` — RadialGauge + MultiSegmentDonut shared SVG primitives.
- **MOD** `src/app/faculty/attendance/command-center/page.tsx` — fully rewritten (role switcher, 4 pages, pre-class YES/NO, BLANK→PRESENT→ABSENT roll call, headcount donut, notification log) from the attached 3,394-line prototype, wired to `useCatalog()` + `useApiResource` + existing endpoints.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing) |
| `node diag.js` (68 routes) | 0 TypeErrors, 0 "Something went wrong" |
| Browser: role switch, 4 pages, pre-class banner, roll call, donut, commit | pass, 0 console errors |
| Mobile 390px overflow | none |

## RBAC Capabilities Matrix — 2026-12-06
### Files changed
- **NEW** `src/config/roles/capabilities-index.ts` — programmatic RBAC capability index.
- **NEW** `RBAC.md` — full 19-role capability matrix reference.
- **NEW** `docs/roles/_subrole-prompts.md` — un-abbreviated prompts for all 19 roles.
- **MOD** `src/config/roles/{admin,sysadmin,staff,operator,deputy_warden,hostel_manager,mess_incharge,caretaker,supervisor,worker,guardian,visitor,parent}.ts` — added `capabilities[]` arrays.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors |
| RBAC.md + subrole-prompts.md generated from live config | 19 roles, ~120 capability entries |

## CCTV & Emergency Notification Handoffs — 2026-12-06
### Files changed
- **NEW** `src/app/(operator)/operator/cctv-emergency/page.tsx` — live CCTV feed grid, emergency alert delivery log, emergency commands state machine, notification channels widget.
- **MOD** `src/lib/mock/fetchShim.ts` — mock entries for `/api/security/cctv/feeds`, `/api/emergency/alerts`, `/api/emergency/commands`.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing) |
| `node diag.js` (68 routes) | 0 TypeErrors, 0 "Something went wrong" |
| Browser: CCTV feeds, emergency alerts, commands, channels | pass, 0 console errors |
| Mobile 390px overflow | none |

## Attendance-First UI & Workflow — 2026-12-06
### Files changed
- **NEW** `src/app/faculty/attendance/pre-class/page.tsx` — pre-class confirmation + period roll call + headcount + standing badges + admin view.
- **MOD** `src/lib/mock/fetchShim.ts` — mock entries for `/api/faculty/attendance`, `/api/faculty/attendance/roster`, `/api/faculty/attendance/confirm`, `/api/faculty/attendance/take`.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing) |
| `node diag.js` (68 routes) | 0 TypeErrors, 0 "Something went wrong" |
| Browser: YES/NO buttons, headcount bar, per-student toggle, commit, roll call, admin view | pass, 0 console errors |
| Mobile 390px overflow | none |

## Class Configuration & Lifecycle Workspace — 2026-12-06
### Files changed
- **NEW** `database/migrations/20271221000001_classes_configuration.sql` — +14 columns on `public.classes`.
- **MOD** `src/contracts/classes.ts` — extended `ClassRow`, `CreateClassInput`, `UpdateClassInput`.
- **MOD** `src/app/api/classes/route.ts` — GET/POST select & insert all new columns.
- **MOD** `src/app/api/classes/[id]/route.ts` — GET/PATCH/DELETE handle new columns.
- **MOD** `src/app/(admin)/admin/classes/page.tsx` — create form + edit modal (4 tabs) + auto-capacity + student count.
- **NEW** `src/app/(admin)/admin/classes/lifecycle/page.tsx` — 5-stage lifecycle workspace.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing) |
| `node diag.js` (68 routes) | 0 TypeErrors, 0 "Something went wrong" |
| Browser: lifecycle 5 stages, edit modal tabs, attendance/evaluation fields | pass, 0 console errors |
| Mobile 390px overflow | none |

## Holidays Wiring — 2026-12-06
### Files changed
- **NEW** `src/lib/holidays.ts` — shared holiday query/helpers.
- **MOD** `src/app/api/hod/schedule/route.ts` — returns week + holidays + per-period isHoliday.
- **MOD** `src/app/api/student/timetable/route.ts` — holidays[] + per-day isHoliday.
- **MOD** `src/app/api/student/attendance-calendar/route.ts` — HOLIDAY status, excluded from absent.
- **MOD** `src/components/hod/ConfigureTimetable.tsx` — holiday banner.
- **MOD** `src/app/(student)/student/timetable/page.tsx` — banner + classId read fix.
- **MOD** `src/lib/mock/fetchShim.ts` — holiday-aware hod/schedule; complaints catch-all skips MOCK_DATA paths.
- **MOD** `src/lib/mock/studentData.ts` — holidays in timetable + attendance-calendar mocks.
- **FIX** misplaced `"use client"` in anti-ragging-config, complaints/categories, student-representatives pages.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing) |
| `node diag.js` (68 routes) | 0 TypeErrors, 0 "Something went wrong" |
| Browser: admin/student timetable banners, attendance holiday | pass, 0 console errors |

## Holidays System — 2026-12-06
### Files changed
- **NEW** `src/app/api/admin/holidays/route.ts` — GET/POST/DELETE on `schedule_exceptions` (override_mode='holiday').
- **NEW** `src/app/api/admin/holidays/bulk/validate/route.ts` + `bulk/commit/route.ts` — CSV dry-run + insert.
- **NEW** `src/app/(admin)/admin/holidays/page.tsx` — holiday calendar: infographics, create form (campus/gate/class scope), list+delete, CSV bulk import.
- **MOD** `src/app/api/gates/schedule/current/route.ts` — also reads campus holidays from `schedule_exceptions`.
- **MOD** `packages/admin-console-kit/manifest/ia.json` — "Holidays" under Academics.
- **MOD** `src/lib/mock/data.ts` — mocks for the 3 new endpoints.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing) |
| `node diag.js` (68 routes) | 0 TypeErrors, 0 "Something went wrong", 0 nav errors |
| Browser: create (campus) / scope switch / bulk commit | pass, 0 console errors |
| Mobile 390px overflow | none |

## Admin Role Pass — 2026-12-05
### Files changed
- **MOD** `src/app/(admin)/admin/students/[id]/page.tsx` — defensive history array extraction (ADM-01).
- **MOD** `packages/admin-console-kit/manifest/ia.json` — removed duplicate "Class Roster" nav entry (ADM-02).
- **MOD** `src/lib/mock/data.ts` — added 4 monthly-review fixtures + dept bulk + students/import entries (ADM-03).
- **MOD** `src/lib/mock/fetchShim.ts` — non-GET requests honor explicit MOCK_DATA before generic ack (ADM-04).
- **NEW** `src/app/api/admin/departments/bulk/validate/route.ts` + `commit/route.ts` (ADM-05).
- **NEW** (earlier this pass) `/admin/classes/[id]`, `/admin/classes/[id]/timetable`, `/student/timetable`, `/admin/departments/import`.
### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 0 errors (filtered pre-existing unrelated) |
| `node diag.js` (66 routes) | 0 TypeErrors, 0 "Something went wrong", 0 nav errors |
| Browser: assign form / roster / dept import / worker data | all pass, 0 console errors |
| Mobile 390px overflow | none on new pages |

## Batch 1 — 2026-12-04 (this session)
### Files changed
- **NEW** `src/app/(student)/student/dashboard/page.tsx` (~590 lines) — fresh dashboard on `/api/hub/student` + catalog.
- **NEW** `src/app/(student)/student/profile-security/pass-qr/page.tsx` (~270 lines) — pass QRs, catalog-driven. **Fixed** its `asChild`-on-Button TS errors (STU-12): replaced with styled `<Link>` helpers (`LinkBtn`/`GhostLink`).
- **MOD** `src/app/(student)/student/layout.tsx` — removed dead `NavContext` import (−1 line).

### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | 9 errors total, **0 in student files**; all 9 pre-existing (admin WIP ×5, landing WIP ×5, admin APIs ×4) |
| `npm run test:unit` | 60 passed, 0 failed |
| `npm run check:no-tabs` | student pages clean; pre-existing violations in `src/app/(admin)/admin/occupancy/page.tsx` |
| `curl /login` | 200 |
| `curl /student/dashboard` | 200 |
| `curl /student/profile-security/pass-qr` | 200 |
| Browser/visual QA | **NOT browser-verified** (browser MCP unavailable this session) |

### Notes
- Pre-existing user WIP (`src/app/(admin)/admin/overview/page.tsx`, `src/components/landing/OrchestratedHomepage.tsx`, `src/ClientProviders.tsx`, `src/lib/mock/`, `src/services/`) was **not touched**.
- `npm run build` was started in the background at the end of the session but had not completed before this checkpoint was written; its result is **not** recorded here and must not be assumed to have passed.

## Batch 2 — 2026-12-04 (reactive mess-token pass)
### Files changed
- **MOD** `src/app/(student)/student/mess/token/page.tsx` (STU-10) — made the `ContextSituationBar` status fields data-driven. Now reads `mealTokens` **and** `eventTokens` **and** `eligibility` (not just `mealTokens.length`), so the bar mirrors the empty-state card below it.
- **MOD** `src/components/mess/MyEventToken.tsx` (STU-11) — added an optional `onStateChange` callback that publishes `{ loading, error, title, active, expiresAt }` upward after each load. `active` is `token exists AND expiresAt > now`.
- **MOD** `src/app/(student)/student/mess/token/[eventId]/page.tsx` (STU-11) — holds the lifted `EventTokenState` in local state; the bar's `statusPill` / `statusSummary` / `severity` now derive from it (active → "Active token" + event title + live expiry; missing/expired → "No active event token" + explanation; loading → neutral "Loading…").

### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | **4 errors total, 0 in these files**; all 4 are pre-existing in `src/app/api/admin/{alumni,config-center}/overview/route.ts` |
| `npm run test:unit` | 60 passed, 0 failed |
| `curl /student/mess/token` | 200 |
| `curl /student/mess/token/ev-test` | 200 |
| `curl /student/dashboard` | 200 |
| `curl /student/profile-security/pass-qr` | 200 |
| Browser/visual QA | **NOT browser-verified** — AC-001..AC-006 of `BRIEF-mess-token-reactive.md` still need a manual load in the two token states |

### Notes
- No backend change. No new dependencies. No public contract change.
- The daily page now counts *all* active tokens (meal + event) for the bar pill, so the bar no longer under-reports when a student has only an event token today.

## Batch 3 — 2026-12-04 (faculty multi-class focus + dashboard widgets)
### Files changed
- **NEW** `src/components/faculty/FacultyFocusContext.tsx` — single-context provider for the focused class + subject + full option list.
- **NEW** `src/components/faculty/ClassFocusSwitcher.tsx` — segmented class switcher + subject pill row (multi-subject classes).
- **NEW** `src/components/faculty/NextTopicCard.tsx` — next session + planned topic (study-materials feed) + "Plan a topic" CTA.
- **NEW** `src/components/faculty/StudentInterestsCard.tsx` — KQ gaps + review engagement + derived "next topic to teach".
- **NEW** `src/components/faculty/StudyMaterialsCard.tsx` — list + inline upload form → `POST /api/faculty/study-materials`.
- **NEW** `src/hooks/useMyClassesFocus.ts` — `/api/faculty/my-classes` → `focusOptions` + flat `subjectCodes`.
- **MOD** `src/components/faculty/FacultyDashboardShell.tsx` — wrapped in `FacultyFocusProvider`, added the switcher + a "My Focus" tab hosting the 3 widgets; removed unused `Button`/`Shield` imports.
- **MOD** `src/lib/mock/facultyData.ts` — added `FACULTY_MY_CLASSES_MOCK`, `FACULTY_STUDY_MATERIALS_MOCK`, `FACULTY_REVIEWS_MOCK`.
- **MOD** `src/lib/mock/data.ts` — imported + spread the 3 new faculty mock objects.

### Verification
| Check | Result |
|-------|--------|
| `npx tsc --noEmit` | **0 errors** project-wide |
| `npx eslint` (6 new/touched faculty files) | **clean** (no warnings) |
| Browser/visual QA | **NOT browser-verified** (dev /api/health unhealthy; DB env) |

### Notes
- No new backend endpoint added — the only write path reuses the existing
  `POST /api/faculty/study-materials` (already auth + CSRF gated).
- No new dependencies. All three new widgets follow the established
  `WidgetBoundary` + `useApiResource` + `useCatalog` catalog-driven pattern.
- The focus model is read-only; "multiple subjects × multiple classes" comes
  straight from the existing `MyClass.subjectCodes` contract.

## Batch 5 — 2026-12-04 (faculty self-profile + assignment docs)
### Files changed
- **NEW** `src/app/api/faculty/profile/route.ts` — self-scoped profile BFF
  (identity + teaching load + assignment history + read-only achievement
  aggregates over `class_session_reviews` / `faculty_assignments` /
  `class_knowledge_clusters` / `study_materials`).
- **NEW** `src/hooks/useFacultyProfile.ts` + `src/app/faculty/profile/page.tsx`.
- **MOD** `src/components/faculty/FacultyDashboardShell.tsx` (My profile link),
  `src/components/faculty/FacultyShell.tsx` (user nav icon), and the faculty
  mock corpus (`FACULTY_PROFILE_MOCK` + Profile nav item) + `data.ts` wiring.

### Verification
| Check | Result |
|-------|--------|
| `tsc --noEmit` | **0 errors** |
| `eslint` (new/touched files) | clean (1 pre-existing `Today's` warning in the shell) |
| Column-name audit vs schema | `users.name`/`department_id`, `employee_details.user_id`, `faculty_assignments.is_active`, `class_knowledge_clusters`, `study_materials.faculty_id` all verified against `database/schema.sql` + migrations |

### Notes
- Self-scoped: the BFF binds every loader to the caller's `userId`; admin/
  sysadmin may pass `?userId=` to view another, faculty may only view self.
- No new migration — the profile reuses existing tables; achievements are
  read-only aggregates (nothing invented).
- Documented the assignment model (D-09): create person (`role='faculty'`) →
  set `classes.class_teacher_id` → `POST /api/faculty-assignments` for subjects.

## Batch 6 — 2026-12-04 (stub removal + class_periods seed)
### Files changed
- **DELETED** `src/app/api/admin/faculty-assignments/route.ts` +
  `src/app/api/admin/faculty/route.ts` (hardcoded fake stubs, no auth/DB,
  no client references).
- **MOD** `src/lib/mock/data.ts` — dropped the stale
  `/api/admin/faculty-assignments` mock key.
- **NEW** `database/seeds/class_periods_seed.sql` — idempotent + self-contained:
  demo faculty + class + 2-period Mon-Fri `class_periods` grid (deterministic
  UUIDs matching `faculty_gatekeeper_seed.sql`).

### Verification
| Check | Result |
|-------|--------|
| Stub orphan audit (`grep` of `/api/admin/faculty*`) | no client `fetch` of either route → safe to delete |
| `class_periods` FK self-sufficiency | seed creates the prerequisite users + class rows (`ON CONFLICT DO NOTHING`) so it runs on a bare DB via service role |
| Schema column audit | `users` NOT NULL set covered; `class_periods` matches `2027…faculty_and_hostel_ops` schema (`UNIQUE (class_id, day_of_week, period_no)`) |

### Notes
- The seed is applied via `psql` (same convention as the other
  `database/seeds/*.sql` files, which use `:var` + `ON CONFLICT DO NOTHING`).
  In **mock mode** no seed is needed — `FACULTY_TODAY_CONFIRMATIONS_MOCK` +
  the `/api/faculty/state` `today`/`schedule` fixtures already populate
  "Next up today".

## Faculty surface expansion — 2026-12-05

### FOUND
- 4 real faculty endpoints had **zero UI**: `/api/faculty/marks`,
  `/api/faculty/marks/submit`, `/api/faculty/assignments`,
  `/api/faculty/internal-exam/propose`.
- `/api/faculty/study-materials` referenced `subject_code` / `file_url` /
  `description` columns that the real `study_materials` table never had
  (the later duplicate `CREATE TABLE IF NOT EXISTS` was a silent no-op), so
  the dashboard materials widgets 500'd in integrated mode.
- 3 faculty widgets (`StudyMaterialsCard`, `NextTopicCard`, `ClassConfirmCard`)
  POSTed without the bearer token, so writes failed auth in integrated mode.
- The faculty shell rendered an **empty nav** whenever the catalog query failed
  and offered no fallback route list.

### CHANGED
- **NEW** `src/app/faculty/marks/page.tsx` — CIE marks entry/lock grid
  (`/api/faculty/my-class/:id` roster + marks GET/POST/submit).
- **NEW** `src/app/faculty/assignments/page.tsx` — create + track assignments.
- **NEW** `src/app/faculty/materials/page.tsx` — publish/list study materials.
- **NEW** `src/app/faculty/internal-exams/page.tsx` — propose internal exam dates.
- **NEW** `src/lib/faculty-nav.ts` — code route registry + catalog merge.
- **MOD** `src/components/faculty/FacultyShell.tsx` — resilient nav merge,
  `book` icon, scrollable mobile tab bar (11 routes no longer crush into 68px).
- **MOD** `src/app/api/faculty/study-materials/route.ts` — real columns,
  dual param/body names, class-scope validation, mapped `url`↔`file_url`.
- **MOD** `src/app/api/faculty/internal-exam/propose/route.ts` — new GET
  (own proposals) + class-assignment/date validation on POST.
- **NEW** `database/migrations/20271215000001_study_materials_subject_description.sql`
  — additive `subject_code` + `description` columns + index.
- **MOD** `database/seeds/faculty_gatekeeper_seed.sql` — 4 new nav rows.
- **MOD** mock corpus/shim — marks/assignments/exam/materials fixtures,
  dynamic `/api/faculty/my-class/:id`, write acks.
- **MOD** 3 widgets — bearer-token headers on writes.

### VERIFIED
| Check | Result |
|-------|--------|
| `npm run typecheck` | 0 new errors (pre-existing unrelated files excluded) |
| `npx eslint` on all touched files | 0 errors |
| Page HTTP 200 | `/faculty`, `/faculty/marks`, `/faculty/assignments`, `/faculty/materials`, `/faculty/internal-exams`, existing faculty routes |
| API auth contract | new/changed routes return `401 UNAUTHORIZED` without a token (auth enforced) |
| Data-path runtime | **not verified** — local Postgres was down (no Docker image) so no seeded DB data |

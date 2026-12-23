# Gate Monitor — Attendance Module Implementation Spec

**Status:** IN PROGRESS
**Branch:** main
**Commits:** `58d3cd690` (core module), `5ecbd5eca` (lint cleanup)
**Owner:** akarsh
**Last updated:** 2026-12-23

---

## 1. What we have today (before this work)

The repo already had ~15 role-scoped attendance route groups and 15+ API trees,
all class-register or gate-movement centric. None of them shared a single
selected-date state, and none exposed a monthly calendar, historical heatmap,
or cross-member-type roster.

**Existing data (PostgreSQL, no new tables needed):**

| Table | Role |
|---|---|
| `users` + `student_details` + `employee_details` | member directory |
| `movement_logs` | gate IN/OUT for all non-visitor roles |
| `worker_attendance_logs` | worker shift ledger |
| `attendance_records` | faculty-marked class register (deduped via `dedupe_key`) |
| `schedule_exceptions` (override_mode='holiday') | campus holidays |
| `attendance_daily` | per-class/day rollup (trigger-maintained) |

---

## 2. What was built

### 2.1 Backend service — `src/server/services/attendance-unified.ts`

Single source of truth for all four module endpoints. No new tables.

| Export | Query target | Key invariants |
|---|---|---|
| `loadAttendanceSummary` | `movement_logs` + `attendance_records` + `users` | late cutoff 09:15 IST; future day ≠ absent |
| `loadAttendanceCalendar` | `movement_logs` + `schedule_exceptions` per month | holiday → `excused`, never `absent`; future → `pending` |
| `loadAttendanceRoster` | all of the above, per-member | register mark wins over movement; missing OUT ≠ early departure |
| `loadAttendanceActivity` | `movement_logs` per day for a full year, per-member or campus | streaks counted only for days with real activity |

### 2.2 API routes (all under `/api/admin/attendance/`)

| Route | Method | Guard |
|---|---|---|
| `/api/admin/attendance/summary` | GET | `withApiChain`, role: admin/sysadmin/principal/vice_principal/supervisor |
| `/api/admin/attendance/calendar` | GET | same |
| `/api/admin/attendance/roster` | GET | same |
| `/api/admin/attendance/activity` | GET | same |

All routes: `force-dynamic`, rate-limited (120 req/min), no public access.

### 2.3 Shared types — `src/lib/attendance/types.ts`

- `AttendanceStatus` union: `present | absent | late | partial | excused | pending | not_scheduled`
- `STATUS_TONE` — single design-token class map used by every view
- `RosterRow`, `DailyDay`, `CalendarResponse`, `SummaryResponse`, `ActivityResponse`

### 2.4 Client fetch helpers — `src/lib/attendance/api.ts`

Four `fetch*` functions using the repo's `authFetch` (JWT + session headers).
No new auth plumbing.

### 2.5 Frontend components — `src/components/admin/attendance/`

| Component | What it renders | Data source |
|---|---|---|
| `MonthlyCalendarView` | HeroUI Calendar via shared `StatusCalendar`, month/year nav, day status colors + completion % | `fetchAttendanceCalendar` |
| `RosterTableView` | TanStack Table v8 (v9 renamed the API), client-side sort, debounced search, status filter, server pagination, CSV export | `fetchAttendanceRoster` |
| `ActivityCalendarView` | GitHub-style contribution grid (custom, no new dep), streak counter, day tooltips | `fetchAttendanceActivity` |
| `MemberDetailView` | Per-member heatmap + day stats for selected date | `fetchAttendanceActivity` + `fetchAttendanceRoster` |

### 2.6 Page — `src/app/(admin)/admin/attendance/page.tsx`

Six tabs sharing **one** selected date (single source of truth):

```
Overview  →  Monthly  →  Roster  →  Activity  →  Individual  →  Workforce
```

- **Overview:** totals + by-type breakdown + roster preview (click a row → jump to Individual)
- **Monthly:** calendar; click a day → sets the shared date → roster/activity/individual re-query
- **Roster:** TanStack table for the shared date
- **Activity:** campus-wide annual heatmap (click a day → jumps to that date)
- **Individual:** requires selecting a member from Roster first
- **Workforce:** the existing `WorkforceAttendancePanel` (preserved, not replaced)

---

## 3. Library decisions

| Library | Decision | Reason |
|---|---|---|
| HeroUI Calendar | **Used** via shared `StatusCalendar` | Native design tokens, accessible RAC calendar under the hood |
| HeroUI Table | **Used** (`@heroui/react` Table re-export in `table-hero.tsx`) | Matches existing admin console style |
| TanStack Table | **Used** v8 (`^8.21.3`) | v9.3.7 renamed the API; v8 is stable and matches the spec's "TanStack Table" reference |
| TanStack Virtual | **Installed** (`^3.15.4`), **not yet wired** | Server-side pagination already covers the 3k-member case; virtualization is a follow-up |
| React DayPicker | **Not used** | `react-day-picker@10` already in deps; the HeroUI Calendar covers the monthly use case without a second calendar library |
| FullCalendar | **Not installed** | Spec lists it as secondary; no scheduling/events view was in scope for this pass. See §5 |
| React Activity Calendar | **Not installed** | Custom heatmap built with design tokens instead — avoids an unmaintained third-party dep |

---

## 4. Verification status

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **PASS** (exit 0) |
| `eslint` on new/modified files | **0 errors**, 6 warnings (all pre-existing patterns: `set-state-in-effect` fires ~430× repo-wide; `incompatible-library` on `useReactTable` is expected) |
| `npm run test:vitest` | 828 passing, **16 pre-existing failures** (auth, import-outbox, S3-backup, CSRF-gate — identical with and without this commit) |
| Production `next build` | **NOT RUN** — residual risk |
| Live API smoke test against real DB | **NOT DONE** — server was not started per instruction |
| Visual UI check in browser | **NOT DONE** |

---

## 5. Remaining work

### P1 — must do before shipping

- [ ] **Run `next build`** to confirm the production bundle compiles
- [ ] **Smoke-test the 4 endpoints** against a dev DB with real `movement_logs` data:
  - `GET /api/admin/attendance/summary?date=<today>`
  - `GET /api/admin/attendance/calendar?month=<this-month>`
  - `GET /api/admin/attendance/roster?date=<today>&limit=10`
  - `GET /api/admin/attendance/activity`
- [ ] **Verify the `loadAttendanceCalendar` SQL** — the `generate_series` CROSS JOIN against `movement_logs` is type-checked only; confirm it returns the right row count for a real month
- [ ] **Wire `@tanstack/react-virtual`** into `RosterTableView` for large rosters (3k+ members) — or formally drop the dep if server-side pagination is deemed sufficient

### P2 — nice to have

- [ ] **FullCalendar scheduling view** — academic calendar, class timings, holiday overlays, RFID maintenance windows. Requires installing `@fullcalendar/react` (v7+ with `temporal-polyfill`). This was explicitly out of scope for the first pass.
- [ ] **Row-level expansion** in `RosterTableView` — show all IN/OUT events for a member on the selected day (the data is already in `movementCount`; the movement details need a new sub-fetch)
- [ ] **Column pinning** — TanStack v8 supports `enablePinning`; the ID + Name columns should pin left on horizontal scroll
- [ ] **CSV export for the full filtered set** — currently the Export button fetches up to 1000 rows; wire a `limit=10000` param through to the API for large departments
- [ ] **Migration pass** — route existing role pages (`/faculty/attendance`, `/student/attendance`, `/hod/attendance`, `/staff/attendance`, `/workers/attendance`) to use the shared `RosterTableView` + `MonthlyCalendarView` where their use case matches. Do **not** migrate pages that have domain-specific views (e.g. faculty live class-taking, student self-view).

### P3 — follow-up

- [ ] **Write unit tests** for `loadAttendanceRoster` and `loadAttendanceCalendar` — mock `query()` from `@/lib/postgres`, assert status derivation for each invariant (holiday → excused, future → pending, missing OUT → not early-departure, register mark wins over movement)
- [ ] **Add E2E test** (Playwright) for the tab flow: load page → click Monthly tab → click a day → confirm Roster tab shows that day's data
- [ ] **Document the 4 new API routes** in the repo's OpenAPI/contract spec if one exists

---

## 6. File manifest

```
NEW  src/server/services/attendance-unified.ts
NEW  src/app/api/admin/attendance/summary/route.ts
NEW  src/app/api/admin/attendance/calendar/route.ts
NEW  src/app/api/admin/attendance/roster/route.ts
NEW  src/app/api/admin/attendance/activity/route.ts
NEW  src/lib/attendance/types.ts
NEW  src/lib/attendance/api.ts
NEW  src/components/admin/attendance/MonthlyCalendarView.tsx
NEW  src/components/admin/attendance/RosterTableView.tsx
NEW  src/components/admin/attendance/ActivityCalendarView.tsx
NEW  src/components/admin/attendance/MemberDetailView.tsx
MOD  src/app/(admin)/admin/attendance/page.tsx        (rewritten as 6-tab module)
MOD  package.json                                      (+ @tanstack/react-table@8, + @tanstack/react-virtual)
MOD  package-lock.json
```

Existing sub-pages under `/admin/attendance/` (`bulk-import`, `hierarchy`,
`reconciliation`) are **untouched** and continue to work.

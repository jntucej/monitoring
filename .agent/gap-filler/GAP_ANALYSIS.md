# Gap Analysis — Person / Record Interactivity

## Operator / Worker Scheduling & Onboarding (this batch)

### Gap
Gate-staff (operator + worker) had **today-only** self-visibility: the worker
"My Shift" page showed just the current check-in/check-out (movement logs). An
operator/worker could NOT see:
- their **next post allocation** (which post they're assigned to next),
- their **upcoming published/active security shifts**,
- their **recurring weekly working hours** (default shift pattern),
- their **recent shift history** in one place.

The data already existed in the DB but was only exposed to supervisors:
- `public.security_shifts` + `public.shift_post_assignments` (operator→post) were
  read only via `GET /api/security/shifts` + `…/assignments` (supervisor-only).
- `public.shifts` / `public.shift_instances` (recurring duty pattern) fed only the
  admin person-profile BFF (`/api/admin/people/:id`), not the operator's own view.

### Root cause
No self-scoped read endpoint for the gate-staff role. Supervisors schedule and
publish shifts; operators were never shown *their* slice.

### Resolved
- **New self-scoped endpoint** `GET /api/operator/my-schedule`
  (`src/app/api/operator/my-schedule/route.ts`, `withAuthorization`, roles
  `["operator","worker"]`, strictly scoped to `auth.userId`). Returns:
  - `next_assignment` — next published/active security-shift post assignment
    (post + time window + status + notes).
  - `upcoming` — next N of the caller's security-shift post assignments.
  - `recurrent` — the caller's recurring weekly duty pattern (`public.shifts`).
  - `recent` — last N of the caller's own shift days (IN/OUT + scans + gates).
- **New component** `src/components/operator/MySchedulePanel.tsx` renders all
  four sections with loading / empty / error states, 60s poll, self-scoped fetch
  (401/403 → keeps last state, no crash, no network spam).
- Wired into **both** homes: operator desk (`(operator)/operator/page.tsx`) and
  worker home (`(operator)/worker/page.tsx`).

### Also fixed in this batch
- `SecurityPresencePanel` — unguarded `fetch`/`r.json()` in a 10s poll loop would
  throw on 401/404 and the `useEffect([seen])` restarted the interval. Now
  guards `!r.ok`, catches network, and uses a ref so acknowledging a popup no
  longer resets the poll cadence.
- `cctv-emergency` page — two of three endpoints **did not exist**
  (`/api/security/cctv/feeds`, `/api/emergency/commands`); the "Emergency
  Commands (State Machine)" section was decorative. Re-pointed the page to real,
  operator-reachable data: `security/posts` (posts on duty) + `emergency/alerts`
  (open alerts, authority-gated with a graceful empty state). Removed the fake
  camera grid, the fake state-machine section, and the cross-tenant
  `/principal/emergency` link.

### Remaining (not blocking)
- Supervisor-facing **publish/assign** workflows (`security/shifts/publish`,
  `…/assignments`, `…/pending-slots`) already exist; onboarding of a *new*
  operator (granting the role + default gate) is still manual via
  `POST /api/operator/claim-gate` + admin user management. A self-service
  "request a shift swap / no-show relief" flow for operators is not yet present.

## Identified gap
Every roster, branch, hierarchy, and dashboard view rendered **bare names and records**
with no way to open the underlying person's full record. Clicking a row or a
"people waiting" number did nothing — data was displayed but not navigable.

## Root cause
- No universal person-profile BFF existed. `students/staff/worker/faculty` each had
  partial, self-scoped profile pages (`/faculty/profile`, `/student/profile`, …) but
  nothing a supervisor/principal could open for *any* user by ID.
- Roster tables (Staff, Departments branch) showed `name + email + role` with no
  drill-down into movement, schedule, status, or role-specific records.

## Resolved
- **Universal profile BFF** added: `GET /api/admin/people/[id]`
  returns identity, presence (IN/OUT), recent in/out movement, and
  role-specific detail (student / faculty / worker / security) — null-tolerant.
- **PersonProfileDrawer** component renders that record (Esc-to-close, refresh).
- Wired into:
  - `?view=staff` — click any roster row → full profile.
  - Departments branch view — click any roster row → full profile.
  - Principal dashboard — "View profile" on any decision's requester.

## Remaining (noted, not blocking)
- Roles-hierarchy DAG intentionally stays a role graph (no per-person rows) —
  correct by design, not a gap.
## Student academics workspace consolidation (this batch)

### Gap
`/student/academics` rendered the AcademicCommandCentre (deep data) but offered
only 4 quick links in its ContextSituationBar. Meanwhile the nav rail exposed 20
flat items, so students hunted through a long list to reach attendance, marks,
exams, assignments, materials, timetable, calendar, session records, and dispute
filing. The hub was a destination, not a navigational workspace — dead-end
navigation and poor discoverability.

### Resolution
- `/student/academics` now renders an **interactive workspace grid** (real
  clickable cards) grouped by Attendance / Marks & Exams / Schedule / Class.
  Every card links to an existing page — no new routes, no dead buttons.
- Expanded `ContextSituationBar` secondary actions to include Session Overview
  and File Attendance Dispute (in addition to attendance, today's classes,
  marks, exams, assignments).
- All targets verified to exist (no dead links).

### Remaining
- Hostel & Fees & Bridge workspaces can follow the same consolidation pattern
  in a later batch (currently still flat nav lists).

## Navigation Consolidation — Drill-Down (this pass)
### Problem
Each role had many flat nav pages with no cross-links between them. Students/faculty/operators/etc. had to backtrack to the rail to reach related records, creating dead-end navigation and shallow page depth.

### Solution
Added a standard "Drill-down navigation" row to key pages in each role. Each page now has:
- **Up-link** to its parent hub/dashboard
- **Down-links** to sibling/related records

Pages are connected in a chain (not isolated), increasing navigation depth and making every page reachable from multiple entry points.

### Roles covered
- **Student**: session-overview, session-distribution, subject/[code], attendance/dispute + academics hub (already had workspace grid)
- **Faculty**: attendance, marks, assignments, materials + academics hub (already had tab consolidation)
- **Supervisor**: home, security, reports
- **Operator**: home, stats, pass-verification, lookup
- **Mess**: home, live, menu-management, inventory-stock, reviews

### Not yet covered
- Admin (77 pages) — already has `/admin/overview` hub
- Approver roles (190 pages across 12 sub-roles) — HOD, principal, wardens, etc.
- Sysadmin (101 pages) — already has `/sysadmin` MissionControl hub


## Batch 10 — remaining student gaps closed

| Gap | Status | Resolution |
|-----|--------|------------|
| Dashboards show numbers but no visual summary | Closed | Shared `infographics.tsx`; Campus pulse on `/student/dashboard` |
| Fees/library/scholarships are bare tables | Closed | Ring/donut/bar summaries derived from the same read-only API payloads |
| Gate history has no summary | Closed | IN/OUT donut + per-gate bars |
| Dead-end charts (no navigation) | Closed | Every infographic tile accepts `href` and drills into its register |
| Inconsistent page-to-page navigation | Closed | `DrillDownNav` on all non-redirect student pages |
| Misplaced nav markup | Closed | Dashboard `DrillDownNav` moved out of `AlertBanner` |

**Deliberately unchanged:** server-side authorization, route set, database
schema. This batch is presentation + navigation only; all data remains the
real read-only API payloads.


## Batch 11 — Faculty/Staff workspace (Classes & Subjects · Staff Ops · Regulation detail)

| Gap | Status | Resolution / boundary |
|-----|--------|------------------------|
| Assigned classes had no config surface (regulation, L‑T‑P‑C, CIE/SEE, thresholds) | Closed | New `Classes & Subjects` tab on `/faculty/academics` reads `/api/faculty/my-classes` config columns + catalog `absentSentinel`. Deep link `?tab=classes`. |
| `useMyClassesFocus` read `data.data.classes` but the route returns `ok(array)` | Closed | Hook now accepts both `MyClass[]` and `{ classes: MyClass[] }`; the class-focus switcher/timetable finally populate. |
| Subject-level "what & how" drill-down (syllabus progress, next-class plan, two-way thread) | Closed (read + reply) | `SubjectDeepDiveDrawer` reads study materials, the next session from `/api/faculty/attendance/upcoming`, public knowledge gaps + the private vault from `/api/faculty/state/gatekeeper`; replies POST `/api/faculty/bridge/reply`. Private items are rendered from the server's `privateVault` and never broadcast; the reply route enforces privacy server-side. |
| Staff/lab operations surface | Closed (read/routing only) | `StaffOperationsCard` on `/staff` and `/staff/my-day`: lab lane from `/api/staff/my-day`, desk lane from `/api/admin/staff/state`, grouped by the ticket's live `category`. Loading/empty/error explicit. |
| Per-field Steward → Owner → Custodian assignment for policies | **Open (documented)** | The live policy registry (`academic_regulations`, `policy_versions`, `governance_matrix`) carries status/version/effective window but **no per-field custody columns**. `PolicyFieldDetailDrawer` shows real version/window/scope/rollback + governance-matrix publish authority and states the custody gap explicitly. Needs a DB/registry change (approval required). |
| Staff 1-tap lab-swap / maintenance / counter verification mutations | **Open (documented)** | No staff-scoped mutation endpoints exist (`/api/admin/staff/state` is read-only; `/api/faculty/forms/submit` is faculty/admin-only). The staff card therefore routes rows into the real request/task workflow instead of faking a local form. Needs new staff mutation routes (approval required). |
| `SubjectDeepDiveDrawer` syllabus % per unit | **Partial** | Progress is derived from study-material presence (units with a posted material). True unit→topic coverage needs a syllabus/coverage table; not fabricated. |

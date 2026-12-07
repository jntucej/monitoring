# Gap Analysis — Person / Record Interactivity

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

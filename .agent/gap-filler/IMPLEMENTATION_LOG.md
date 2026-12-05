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

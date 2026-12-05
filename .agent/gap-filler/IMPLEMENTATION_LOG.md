# Implementation Log — Gap Filler

## Completed

### 1. Faculty marks → Student marks ✅ RESOLVED
- UI at `/oie/marks-publish` (controller_examinations). Flow:
  DRAFT → LOCKED → PUBLISHED → `/api/student/marks` reads PUBLISHED only.
- `src/app/(approver)/oie/marks-publish/page.tsx`

### 2. Study materials → Student UI ✅ RESOLVED
- Student shelf at `/student/materials`, scoped by the API to the student's own
  dept/year/section, with search + type filters and open links.
- `src/app/(student)/student/materials/page.tsx`

### 3. Bridge replies → Student ✅ ALREADY CONNECTED
- `/api/student/state` serialises `confirmed_knowledge` into
  `authorityBridge.classFeedItems`; `StudentAuthorityBridge` renders them.

### 4. Live attendance → attendance_records ✅ RESOLVED
- On session `close`, the roster is upserted into `attendance_records`
  (`dedupe_key = personId-YYYY-MM-DD`, same invariant as manual take).
  Class/period/session live in `meta` because the table has no `class_id`.
- The live-start UI now loads the **real class roster** from
  `/api/faculty/my-class/[id]` instead of the built-in demo names.
- The route is auth-gated to `faculty|hod|admin|sysadmin` (was unauthenticated).
- `src/app/api/faculty/attendance/session/route.ts`,
  `src/app/faculty/attendance/live/page.tsx`

### 5. Mentee actions → Student ✅ RESOLVED
- `GET /api/student/mentor` returns the student's own mentor (name, dept, email,
  assignment year/status) + light stats (60-day attendance, open complaints,
  advising-note count). Note **content** is never serialised.
- `StudentMentorCard` on `/student/profile`.
- Fixed two real write-path defects:
  - `mentee_counseling_notes` column is `student_id`, not `mentee_id`
    (the NOTE action always failed at runtime).
  - Ownership check hardcoded `academic_year = 2027` while the list route did
    not, so valid mentees could fail every action.

### 6. Workforce attendance (staff / faculty / security / workers) ✅ NEW
- **Problem**: `/admin/attendance` was student-only. Staff, faculty, security
  (supervisor/operator) and workers had no unified in/out ledger, no full
  movement record, and no way to record a manual entry/correction. The
  `/api/staff/register` API existed but had **no UI consumer**, and the
  monthly review panels only showed roll-ups.
- **API**: `GET /api/admin/workforce/attendance?date=&category=&search=`
  - Merges `movement_logs` (faculty/staff/security) with
    `worker_attendance_logs` (workers) into one per-person record.
  - Returns first-in, last-out, last direction, status
    (`on_campus|left|absent`), late flag, movement count, and the **complete
    ordered IN/OUT list** for the day.
  - Summary: on-campus / present / left / absent / late / total movements,
    plus per-category counts.
  - `POST` records a manual `IN`/`OUT` or a correction. Movement-log rows for
    faculty/staff/security carry `is_manual` / `is_correction` /
    `original_log_id` / `correction_reason`; worker rows go to the worker
    ledger. A DB trigger keeps `campus_occupancy` + `daily_stats` in sync.
  - Authorization: `admin|sysadmin|principal|vice_principal|supervisor`.
    Students/visitors/parents cannot be targeted (role check on the person).
- **UI**: `/admin/attendance` now has two tabs — **Students** (existing
  class-register view) and **Staff, Faculty & Workers** (new
  `WorkforceAttendancePanel`). The workforce tab has category chips
  (All/Faculty/Staff/Security/Workers), search, date picker, KPI strip, a
  per-person table, and a detail drawer with the full movement timeline and
  actions (Mark IN now / Mark OUT now / Correct last record).
- `src/app/api/admin/workforce/attendance/route.ts`
- `src/components/admin/WorkforceAttendancePanel.tsx`
- `src/app/(admin)/admin/attendance/page.tsx`
- Mock mode: `/api/admin/workforce/attendance` is served from the fetch shim
  with realistic staff/faculty/security/worker rows; manual actions persist
  in-memory for the session so the flow is demonstrable without a backend.

## Verified connections (no gaps)

| Workflow | Status |
|----------|--------|
| Assignment lifecycle (create → submit → grade → student sees grades) | ✓ |
| Attendance manual take → attendance_records → student reads | ✓ |
| Attendance amend → ATTENDANCE_LOCKED event → HOD freeze-status | ✓ |
| Internal exam proposals → HOD exam review | ✓ |
| Bridge replies → confirmed_knowledge → student state feed | ✓ |
| Marks publish → controller → student reads PUBLISHED | ✓ |
| Study materials → student materials page | ✓ |
| Mentee → student mentor card | ✓ |
| Live attendance close → attendance_records | ✓ |
| Workforce attendance ledger (staff/faculty/security/workers) | ✓ |

## Remaining (deferred)

1. `attendance_records.class_id` does not exist, yet
   `/api/faculty/attendance/roster` joins on it. Fixing needs an additive
   migration + backfill — a DB change requiring approval. The live-session
   writer deliberately avoids the column.
2. Live-session proof photo / physical-count reconciliation is not persisted
   (no column; the count is a reconciliation input, not an attendance fact).
3. Role-page sprawl in principal/vice-principal/HOD — needs a dedicated
   consolidation pass.

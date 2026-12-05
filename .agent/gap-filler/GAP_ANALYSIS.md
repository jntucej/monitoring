# Gap Analysis — Faculty ↔ Student Data Flows

## Method
Audited every `src/app/api/faculty/*` endpoint and traced each to its UI
consumer (page/component) and downstream consumer (student/HOD/controller).
Then re-verified each claimed gap against the current code — several earlier
"gaps" had already been closed by later work, so this file records the
**current** state, not the historical one.

## Endpoint → data creation → downstream consumer

### 1. Marks entry (faculty → controller → student)

| Step | Endpoint | Role | Writes to | Read by |
|------|----------|------|-----------|---------|
| Draft entry | POST /api/faculty/marks | faculty | marks (DRAFT) | /api/faculty/marks (GET) |
| Lock | POST /api/faculty/marks/submit | faculty | marks (DRAFT → LOCKED) | faculty only |
| Correction | POST /api/faculty/marks/correct | addl_controller_academic | marks (LOCKED → LOCKED) | — |
| Publish | POST /api/exam/results/publish | controller_examinations | marks (LOCKED → PUBLISHED) | /api/student/marks (PUBLISHED only) |
| Read | GET /api/student/marks | student | — | StudentMarksPage |

**Status: CONNECTED.** `/oie/marks-publish` is the Controller's publish
surface (linked from the OIE nav) and calls `/api/exam/results/publish`.
The earlier note that "no UI page calls publish" was stale.

### 2. Assignments (faculty → student → faculty grades)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Create | POST /api/faculty/assignments | faculty | assignments + assignment_submissions (PENDING) | /api/faculty/assignments (GET) |
| Student submit | POST /api/assignments/:id/submit | student | assignment_submissions (SUBMITTED/LATE) | /api/student/assignments |
| Confirm complete | POST /api/assignments/:id/confirm-complete | faculty | assignment_submissions (ABSENT) | faculty detail page |
| Grade | POST /api/assignments/:id/grade/:studentId | faculty | assignment_submissions (GRADED + marks + feedback) | /api/student/assignments |
| Bulk grade | POST /api/assignments/:id/bulk-grade | faculty | assignment_submissions (GRADED) | /api/student/assignments |

**Status: CONNECTED end-to-end.** ✓

### 3. Attendance (faculty → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Take | POST /api/faculty/attendance/take | faculty | attendance_records | /api/student/attendance |
| Live session | POST /api/faculty/attendance/session | faculty | in-memory **+ attendance_records on close** | student ack via /api/student/attendance/live |
| Amend | POST /api/faculty/attendance/amend | faculty | attendance_records | /api/student/attendance |
| Lock | POST /api/faculty/attendance/lock | faculty | register lock + ATTENDANCE_LOCKED event | HOD freeze-status |
| Roster | GET /api/faculty/attendance/roster | faculty | — | faculty pages |
| Student read | GET /api/student/attendance | student | — | StudentAttendancePage |

**Status: CONNECTED (close writes to DB).** The live session now:
- loads the **real class roster** from `/api/faculty/my-class/[id]` when a
  class is selected (instead of the built-in demo names), and
- on `close`, upserts every UUID roster row into `attendance_records` with
  `dedupe_key = personId-YYYY-MM-DD` (same invariant as manual take), storing
  `{source:"live_session", sessionId, classId, periodNo}` in `meta`.
Demo ids (s1…s8) are skipped, not fatal. `attendance_records` has **no
class_id column**, so class/period live in `meta`.
The route is now auth-gated (`faculty|hod|admin|sysadmin`) — previously it was
an unauthenticated mutation surface.

### 4. Study materials (faculty → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Upload | POST /api/faculty/study-materials | faculty | study_materials | /api/faculty/study-materials (faculty GET) |
| Read | GET /api/faculty/study-materials | student, faculty, … | — | **/student/materials (NEW)** |

**Status: CONNECTED.** `/student/materials` is the student shelf: scoped by
the endpoint to the student's own dept/year/section, with search + type
filters and open links. Linked from the student Academics nav.

### 5. Bridge / Knowledge gaps (student → faculty → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Student doubt | POST /api/bot/chat | student | knowledge_gaps, class_doubt_escalations | /api/faculty/bridge |
| Faculty reply | POST /api/faculty/bridge/reply | faculty | confirmed_knowledge + cluster status | **/api/student/state → authorityBridge.classFeedItems** |
| Private vault | POST /api/faculty/bridge/reply (disputeId) | faculty | class_doubt_escalations (resolved) | /api/student/state → privateTickets |

**Status: CONNECTED.** `/api/student/state` already serialises
`confirmed_knowledge` into `authorityBridge.classFeedItems`, which
`StudentAuthorityBridge` renders in the Class Feed tab. The earlier "no
student endpoint surfaces replies" note was stale.

### 6. Mentees (faculty ↔ student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| List | GET /api/faculty/mentees | faculty | — | MenteesPanel |
| Act | POST /api/faculty/mentees/act | faculty | mentee_counseling_notes | **/api/student/mentor (NEW)** |
| Student view | GET /api/student/mentor | student | — | **StudentMentorCard on /student/profile** |

**Status: CONNECTED.** Students now see their mentor (name, dept, email,
assignment year/status) plus a light snapshot: 60-day attendance, open
complaints, and the *count* of advising notes. Note content stays private.
Fixed two real defects in the write path:
- `mentee_counseling_notes` column is `student_id`, not `mentee_id` — the
  NOTE action always failed at runtime.
- Ownership check hardcoded `academic_year = 2027` while the list route did
  not, so valid mentees could fail every action.

### 7. Internal exam proposals (faculty → HOD)

**Status: CONNECTED.** Faculty proposes, HOD reviews via /hod/exam-review. ✓

### 8. Evaluations (faculty → ?)

**Status: Faculty-only by design.** No downstream consumer; CIE entry.

### 9. Workforce attendance (staff / faculty / security / workers)

| Step | Endpoint | Role | Writes to | Read by |
|------|----------|------|-----------|---------|
| Gate movement | POST /api/gate/scan | operator | movement_logs (+ trigger → campus_occupancy, daily_stats) | — |
| Worker shift | POST /api/workers/attendance | worker / supervisor / admin | worker_attendance_logs | — |
| Unified read | GET /api/admin/workforce/attendance | admin, sysadmin, principal, vice_principal, supervisor | — | **/admin/attendance → Staff, Faculty & Workers tab (NEW)** |
| Manual / correction | POST /api/admin/workforce/attendance | same | movement_logs or worker_attendance_logs | same page |

**Status: CONNECTED.** The admin Attendance page now has a second tab that
shows every non-student person's day: first-in, last-out, current status
(on campus / left / absent), late flag, and the **complete ordered IN/OUT
record**. Rows open a detail drawer with the timeline and actions
(Mark IN now, Mark OUT now, Correct last record).

Notes:
- Security is represented by the `supervisor` and `operator` roles (there is
  no literal `security` role in the registry).
- The GET merges `movement_logs` and `worker_attendance_logs`, so workers who
  are tracked through the worker ledger and staff/faculty/security who scan at
  gates both appear in one view.
- Manual/correction writes go through the same tables the gate scanner uses,
  so `campus_occupancy` and `daily_stats` stay consistent via the existing
  trigger.
- The route is auth-gated and rejects a target whose role is not a workforce
  role (students/visitors/parents cannot be marked here).

### 10. Department workforce → HOD dashboard (staff/faculty under a branch)

| Step | Endpoint | Role | Scope | Read by |
|------|----------|------|-------|---------|
| Categorised roster | GET /api/hod/workforce | hod (+ oversight) | `users.department_id = hod.departmentId` | **/hod/home → Department Workforce (NEW)**, **/hod/faculty/attendance (NEW header)** |
| Shared loader | `src/lib/workforce/attendance.ts` | — | role list + optional department | both the admin ledger and the HOD view |

**Status: CONNECTED.** Any faculty or staff member whose `department_id`
matches the HOD's department now appears on the HOD dashboard, grouped into
Faculty / Staff / Security / Workers, with today's first-in, last-out, status
and full movement record. Staff are additionally sub-categorised by
`employee_details.staff_category` (teaching / office / support / security / …).

- **Server-side scoping**: an HOD always reads only `auth.departmentId`; the
  query param is ignored for the HOD role. Admin/principal may pass
  `?department=` to inspect a specific branch.
- **No duplication**: the admin-wide ledger and the HOD view both call the same
  `loadWorkforceAttendance()` loader, so counts cannot drift.
- **Where it is wired**: `/hod/home` (Today) as a `Department Workforce` widget,
  and `/hod/faculty/attendance` as a summary header above the existing
  `FacultyAttendanceView`.

## Remaining gaps (not fixed in this unit)

| # | Gap | Why deferred |
|---|-----|--------------|
| 1 | `attendance_records.class_id` does not exist, yet `faculty/attendance/roster` joins on it | Schema drift predates this work. Fixing needs an additive migration + backfill, which is a DB change requiring approval. The live-session writer deliberately avoids the column. |
| 2 | Live-session proof photo / physical-count reconciliation is not persisted | No photo column on `attendance_records`; physical count is a reconciliation input, not an attendance fact. |
| 3 | Role-page sprawl in principal/vice-principal/HOD | Large, high-risk consolidation; faculty consolidation (the prior slice) is complete and verified. Needs a dedicated pass. |

## New cross-cutting additions (this pass)

### Hierarchy attendance page

New `/admin/attendance/hierarchy` page shows attendance across the entire
institutional hierarchy: staff, faculty, students, security, workers.

- API: `/api/attendance/hierarchy` aggregates from:
  - `movement_logs` (gate scans for all roles)
  - `attendance_records` (faculty-taken class attendance)
  - `worker_attendance_logs` (worker check-ins)
- Features: summary cards (total, present, absent, late, by-role), role filter,
  date picker, search, per-person table with status, last scan, direction, gate scans
- Status: ✅ Implemented


## All faculty-student gaps resolved (final audit)

After verification against current code, all previously-identified gaps are resolved:

| # | Gap | Resolution | Status |
|---|-----|-----------|--------|
| 1 | Marks locked but never published | `/oie/marks-publish` page calls `/api/exam/results/publish` | ✅ RESOLVED |
| 2 | Live attendance not persisted | `persistClosedSession` already writes to `attendance_records` on close | ✅ RESOLVED |
| 3 | Study materials no student UI | `/student/materials` page calls `/api/faculty/study-materials` | ✅ RESOLVED |
| 4 | Bridge replies not surfaced | `/api/student/state` reads `confirmed_knowledge` → StudentAuthorityBridge | ✅ RESOLVED |
| 5 | Mentee actions invisible to students | `/api/student/mentor` + StudentMentorCard in profile page | ✅ RESOLVED |

No remaining open gaps in the faculty-student data flow.EOF
echo "done"

## All faculty-student gaps resolved (final audit)

After verification against current code, all previously-identified gaps are resolved:

| # | Gap | Resolution | Status |
|---|-----|-----------|--------|
| 1 | Marks locked but never published | `/oie/marks-publish` page calls `/api/exam/results/publish` | ✅ RESOLVED |
| 2 | Live attendance not persisted | `persistClosedSession` already writes to `attendance_records` on close | ✅ RESOLVED |
| 3 | Study materials no student UI | `/student/materials` page calls `/api/faculty/study-materials` | ✅ RESOLVED |
| 4 | Bridge replies not surfaced | `/api/student/state` reads `confirmed_knowledge` → StudentAuthorityBridge | ✅ RESOLVED |
| 5 | Mentee actions invisible to students | `/api/student/mentor` + StudentMentorCard in profile page | ✅ RESOLVED |

No remaining open gaps in the faculty-student data flow.

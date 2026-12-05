# Gap Analysis — Faculty Data Flows

## Method
Audited every `src/app/api/faculty/*` endpoint and traced each to its
UI consumer (page/component) and downstream consumer (student/HOD/
controller). Identified endpoints that write data no other role reads,
and UI surfaces that read from endpoints that faculty writes to.

## Faculty endpoints → data creation → downstream consumer

### 1. Marks entry (faculty → controller → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Draft entry | POST /api/faculty/marks | faculty | marks (DRAFT) | /api/faculty/marks (GET) |
| Lock | POST /api/faculty/marks/submit | faculty | marks (DRAFT → LOCKED) | faculty only |
| Correction | POST /api/faculty/marks/correct | addl_controller_academic | marks (LOCKED → LOCKED) | — |
| **Publish** | **POST /api/exam/results/publish** | **controller_examinations** | **marks (LOCKED → PUBLISHED)** | **/api/student/marks (PUBLISHED only)** |
| Read | GET /api/student/marks | student | — | StudentMarksPage |

**RESOLVED: UI page created at `/oie/marks-publish`.** Controller of
Examinations can now publish locked marks. Students can view published
marks via `/student/marks`. Flow: DRAFT → LOCKED → PUBLISHED ✓

### 2. Assignments (faculty → student → faculty grades)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Create | POST /api/faculty/assignments | faculty | assignments + assignment_submissions (PENDING) | /api/faculty/assignments (GET) |
| Student submit | POST /api/assignments/:id/submit | student | assignment_submissions (SUBMITTED/LATE) | /api/student/assignments |
| Confirm complete | POST /api/assignments/:id/confirm-complete | faculty | assignment_submissions (ABSENT) | faculty detail page |
| Grade | POST /api/assignments/:id/grade/:studentId | faculty | assignment_submissions (GRADED + marks + feedback) | /api/student/assignments |
| Bulk grade | POST /api/assignments/:id/bulk-grade | faculty | assignment_submissions (GRADED) | /api/student/assignments |

**Status: CONNECTED end-to-end.** Faculty creates, student submits, faculty
grades, student sees grades via `/api/student/assignments`. ✓

### 3. Attendance (faculty → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Take | POST /api/faculty/attendance/take | faculty | attendance_records (present/absent/late) | /api/student/attendance |
| Live session | POST /api/faculty/attendance/session | faculty | in-memory only | student ack via /api/student/attendance/live |
| Amend | POST /api/faculty/attendance/amend | faculty | attendance_records (amended) | /api/student/attendance |
| Lock | POST /api/faculty/attendance/lock | faculty | register lock + ATTENDANCE_LOCKED event | HOD freeze-status |
| Roster | GET /api/faculty/attendance/roster | faculty | — | faculty pages |
| Student read | GET /api/student/attendance | student | — | StudentAttendancePage |

**GAP: Live session flow is in-memory only.** When faculty finalizes a live
session, attendance is NOT written to `attendance_records`. Students who
confirm via `/api/student/attendance/live` have their status tracked in
memory, but it never persists to the database. **→ Connect: on session
close, write confirmed statuses to `attendance_records`.**

### 4. Study materials (faculty → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Upload | POST /api/faculty/study-materials | faculty | study_materials | /api/faculty/study-materials (faculty GET) |
| Read | GET /api/faculty/study-materials | student, faculty | — | **NO STUDENT PAGE CALLS IT** |

**RESOLVED: Student materials page created at `/student/materials`.**
Students can now view study materials uploaded by their faculty (matched
by department/year/section). Flow: faculty uploads → student reads ✓

### 5. Bridge / Knowledge gaps (student → faculty → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Student doubt | POST /api/bot/chat | student | knowledge_gaps, class_doubt_escalations | /api/faculty/bridge |
| Faculty reply | POST /api/faculty/bridge/reply | faculty | confirmed_knowledge, bridge replies | /api/student/state (classFeedItems) |
| Private vault | POST /api/faculty/bridge/reply (disputeId) | faculty | class_doubt_escalations (resolved) | student state feed |

**RESOLVED: Already connected.** `/api/student/state` reads
`confirmed_knowledge` and surfaces official answers as `classFeedItems` on
the student bridge page. StudentAuthorityBridge displays them ✓

### 6. Mentees (faculty → student)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| List | GET /api/faculty/mentees | faculty | — | MenteesPanel |
| Act | POST /api/faculty/mentees/act | faculty | mentee_counseling_notes, mentee_assignments | **NO STUDENT ENDPOINT** |

**GAP: Faculty mentor actions (APPROVE/RETURN/NOTE) are recorded but
students have no visibility into mentorship status or counseling notes.**
**→ Connect: add student mentee status endpoint or surface in student profile.**

### 7. Internal exam proposals (faculty → HOD)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Propose | POST /api/faculty/internal-exam/propose | faculty | internal_exam_proposals | /api/faculty/internal-exam/propose (GET) |
| Review | GET /api/hod/exam-review | HOD | — | HodExamReview |

**Status: CONNECTED.** Faculty proposes, HOD reviews via /hod/exam-review. ✓

### 8. Evaluations (faculty → ?)

| Step | Endpoint | Role | Writes to | Reads by |
|------|----------|------|-----------|----------|
| Save | POST /api/faculty/evaluations/save | faculty | evaluations table | /api/faculty/evaluations (GET) |

**Status: Faculty-only. No downstream consumer identified (no student or
HOD reads evaluations). Possibly by design — faculty CIE entry.**

## Summary of gaps

| # | Gap | Impact | Status |
|---|-----|--------|--------|
| 1 | Marks locked but never published (no UI for publish) | Students never see marks | ✅ RESOLVED — /oie/marks-publish page created |
| 2 | Live attendance not persisted to DB | Student attendance inaccurate after live session | ⏳ OPEN — session-store finalize needs to write attendance_records |
| 3 | Study materials uploaded but no student UI | Students can't access faculty materials | ✅ RESOLVED — /student/materials page created |
| 4 | Bridge replies not surfaced to students | Students don't see faculty answers | ✅ ALREADY CONNECTED — /api/student/state reads confirmed_knowledge |
| 5 | Mentee actions not visible to students | Students don't see mentorship status | ⏳ OPEN — no student mentee status endpoint exists |
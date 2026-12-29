# CEJOS Academic Relationship & Integration Integrity Audit
Start: 2026-12-29 — Read-only, static + live-DB (read-only queries only). No service started/stopped/modified. No writes, no migrations, no source edits.

## Data model baseline (verified live, read-only)

### Core tables
- `users` (identity: role, department_id, unique_id, login_identifier, status, assigned_hostel, supervised_locations)
- `students` (academic record: roll, department, year, section, status, hostel_block, room_number) — `students.id == users.id` (1:1 confirmed, 1542/1542)
- `student_details` (roll, year, section, department, branch, class_id?, guardian_id, room_id, hostel_block…) — 1534 rows; keyed by `user_id`
- `classes` (department_id, year, section, name, class_teacher_id, class_incharge_id, academic_year, semester)
- `faculty_assignments` (faculty_id→users, class_id→classes, subject_code, role, is_active) — 12 rows live
- `teaching_assignments` (user_id, course_offering_id, scope_type, role_in_course) — **0 rows**
- `class_rosters` (tenant_id, section_id, student_id, source, imported_batch_id, removed_at) — 1524 rows
- `class_sections` (section_id, academic_year, regulation_code, program_code, branch_code, year_of_study, semester_no, section_name, standard/max_strength, class_in_charge_id, hod_id) — separate from `classes`
- `roster_bindings` (window_id, student_id, ht_no, name, cgpa, advisor_id, status) — 83 rows, different concept (advisory window, not class)
- Hostel: `hostel_buildings`, `hostel_rooms` (building_id, warden_id), `hostel_room_allotments` (student_id→users), `student_details.room_id/warden_id/hostel_block/room_number`
- Attendance: `attendance_records` (person_id, date, status, dedupe_key, class_id, period_no)
- `student_effective_academic_status`, `student_effective_year` — derived status

## CONFIRMED defects

### D-001 (Critical) — 4 students have no `student_details` row
```
users role='student' = 1542
student_details = 1534
users w/o student_details = 9   (some may be non-student roles; 4 confirmed orphans in join)
```
- **Source**: `student_details` is the roster/section source for `my-class` and `attendance/roster` (`JOIN student_details sd ON sd.user_id = u.id`).
- **Effect**: any student whose `student_details` row is missing (or whose `department/year/section` on `student_details` disagrees with their class) is **invisible to the class roster** even though they exist in `users` + `students`. This is a direct cause of "faculty assigned to a class but the student list does not load".
- **Status**: CONFIRMED (query: `SELECT u.id FROM users u WHERE u.role='student' AND NOT EXISTS (SELECT 1 FROM student_details sd WHERE sd.user_id=u.id)`).

### D-002 (High) — Two student-retrieval paths disagree
- `GET /api/faculty/my-class/[id]` (roster) uses:
  `user.department_id = class.department_id AND sd.year = class.year AND sd.section = class.section`
  (exact match, **no** NULL/empty section defaulting, **no** `deleted_at` filter)
- `GET /api/faculty/attendance/roster` uses:
  `sd.department = class.department_id AND sd.year = class.year AND coalesce(NULLIF(trim(sd.section),''),'A') = class.section` **and** `u.deleted_at IS NULL`
- **Same class, different student sets.** A student with an empty section resolves to 'A' in the attendance roster but is excluded from the my-class roster (and vice-versa). This is why "candidate/student lists do not load automatically" in one module but appear in another.
- Note: `my-class` joins on `u.department_id` while `attendance/roster` joins on `sd.department` — two different department columns can diverge (user's vs. student_details').

### D-003 (Critical) — A live class has zero students
`0e2b0000-0011-0000-0000-000000000011` (dept `1ef2420e-…`, year 3, section A) — the same class that has **10 faculty assignments** (SE, ES, DEE, IDS, IS, etc.) resolves to **0 students** by both exact and defaulted section. A faculty member assigned to this class sees an empty roster. This is the exact reported symptom.

### D-004 (High) — `faculty_assignments` vs `teaching_assignments` dual source
- `faculty_assignments` (class_id + subject_code, 12 rows) is the table the faculty scope guard reads:
  `EXISTS (SELECT 1 FROM faculty_assignments fa WHERE fa.class_id=c.id AND fa.faculty_id=$2 AND fa.is_active)`
- `teaching_assignments` (course_offering scope, **0 rows**) is a parallel, unused-in-practice system.
- Two different "faculty-to-class" relationship tables exist; only one is live. Modules that key on course offerings (`teaching_assignments`, `course_offerings`, `timetable_slots`) will find no faculty, while modules keying on `faculty_assignments`+`classes` work. Divergent sources of truth.

### D-005 (Medium) — `class_rosters` keyed on `section_id` (class_sections), not `classes`
- `class_rosters` (1524 rows) stores `section_id` → `class_sections.section_id` and `student_id` (1523 match `students.id`).
- But the faculty roster/attendance paths do **not** read `class_rosters`; they reconstruct membership from `student_details.department/year/section`. So `class_rosters` is a **separate, write-mostly** table (used by import-commit + auto-assign mentor groups) that the read paths ignore. Membership can exist in `class_rosters` but not surface in the faculty UI, and vice-versa.

### D-006 (High) — `student_details.class_id` FK exists but is unused by roster paths
`student_details.class_id -> classes.id` exists as an FK, yet `my-class`/`attendance/roster` never filter on it — they re-derive membership from department+year+section. If `student_details.class_id` is populated it is authoritative-but-ignored; if null it's another reason lists don't load. Inconsistent identifier: class membership via `class_id` vs. via `(department,year,section)`.

## Identifier inconsistency register (partial)
- `student_id` vs `user_id`: `class_rosters.student_id`→`students.id`==`users.id`; `attendance_records.person_id`→`users.id`; `hostel_room_allotments.student_id`→`users.id`. Mostly aligned but the **column name** differs (student_id/person_id) for the same users PK.
- `department_id` (classes, users) vs `department` (student_details, students, class_rosters) — two different types: UUID (`classes.department_id`) vs TEXT (`student_details.department`, `students.department`). Join across them is implicit.
- `class_id` (student_details, attendance_records) vs `section_id` (class_rosters → class_sections) — two different "which class" identifiers.
- `class_sections` (formal, regulation/program/semester coded) vs `classes` (dept/year/section) — parallel academic-section models.

## BLOCKED / UNVERIFIED
- B-01 Runtime propagation (does assigning a faculty live-refresh the student list in the UI?) — BLOCKED: no-start boundary. Static analysis of hooks below.
- U-01 RLS policies on `student_details`/`classes` — need to inspect `pg_policies` (read-only, pending).
- U-02 Which of the 9 users-without-student_details are students vs other roles — pending exact query.

## Next
Trace faculty-assignment creation API + frontend hooks; hostel relationship; RLS; tests. See follow-up files.

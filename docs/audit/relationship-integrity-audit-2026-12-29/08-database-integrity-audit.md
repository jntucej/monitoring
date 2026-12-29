# DATABASE INTEGRITY AUDIT

## Schema layer findings (live, read-only)

### D-022 (Critical) — `classes.department_id` is untyped TEXT mixing codes and UUIDs
- 27 of 29 classes store **code strings** (`CSE`,`IT`,…); 2 store **UUIDs** (`1ef2420e-…` IT 3A, `b6fb9ebf-…` DSCE 2D).
- Students/faculty `users.department_id` is likewise mixed: 15 faculty have **NULL** department, 6 have the UUID, the rest codes.
- The roster join `u.department_id = c.department_id` therefore only matches when both sides use the same literal form:
  - IT 3A (`1ef2420e-…`): 5 students have `users.department_id='1ef2420e-…'` → **5 match**; the other 290 IT students carry the code `IT` → excluded. A faculty whose user row carries `department_id='IT'` sees 0 students.
  - DSCE 2D (`b6fb9ebf-…`): **0 students** in either form → permanently empty.
- No FK, no CHECK, no normalization: `classes.department_id` has no relationship to `departments.id/code` at all. **This is the primary data cause of "faculty assigned but lists don't load."**

### D-023 (High) — No FK `classes.department_id → departments`
- `departments` has `id (uuid), code, numeric_code` but `classes.department_id` is free TEXT with no constraint and not even consistently one of those identifiers. Orphan department refs are unrepresentable-but-possible.

### D-024 (High) — `faculty_assignments.subject_code` has no referential integrity
- `subject_code` (varchar(10)) is validated only by app code; no FK to `curriculum_subjects`. Duplicates on the live data are impossible (unique (faculty_id,class_id,subject_code) index) but a typo'd subject code is undetectable.

### D-025 (Medium) — `teaching_assignments.course_offering_id` is TEXT with no FK
- `course_offerings.id` is a UUID; `teaching_assignments.course_offering_id` is TEXT and **not an FK**. The 0-row table is inert; if populated, type-mismatch and orphan refs are possible.

### D-026 (High) — 19 students have no `class_rosters` row; 9 have no `student_details` row
- Students: 9 (QA/smoke-test + JADI AKARSH) lack `student_details` → invisible to every roster query that joins `student_details` (my-class, attendance/roster). All 9 are `ACTIVE`, so they are not filtered out — they are simply **missing the join row**.
- 19 students lack a live `class_rosters` binding → invisible to the (intended) enrollment table and to `resource-library/permissions.ts` student-scope checks.

### D-027 (Medium) — `class_rosters.section_id` is NULL on 1451/1524 rows
- The unique constraint is `(section_id, student_id, enrolled_at)` — with NULL section_id the uniqueness degrades to (student_id, enrolled_at). Section membership is effectively unrecorded for 95% of enrollments.

### D-028 (Medium) — `class_periods.faculty_id` NULL on 6/49 rows; no NOT NULL
- A period with no faculty renders as a schedule entry nobody owns; `faculty/state` simply excludes it (`cp.faculty_id = $1`).

### D-029 (Low) — Duplicate-ish data: `students` table holds `department` values that include both UUIDs and codes
- `students.department` distinct values: 2 UUIDs + 8 codes. Three student-ish tables (`users`, `students`, `student_details`) each carry a department field with **no constraint keeping them equal**.

## Read-only diagnostics (prepared, NOT executed as writes)
```sql
-- faculty assignments referencing a class whose dept form has no students
SELECT fa.id, c.name, c.department_id
FROM faculty_assignments fa JOIN classes c ON c.id = fa.class_id
WHERE fa.is_active
  AND NOT EXISTS (
    SELECT 1 FROM users u JOIN student_details sd ON sd.user_id=u.id
    WHERE u.role='student' AND u.department_id=c.department_id
      AND sd.year=c.year AND sd.section=c.section);

-- students missing the details join row
SELECT u.id, u.name, u.department_id FROM users u
WHERE u.role='student' AND NOT EXISTS (SELECT 1 FROM student_details sd WHERE sd.user_id=u.id);

-- three-way department mismatch
SELECT u.id FROM users u
JOIN students s ON s.id=u.id
JOIN student_details sd ON sd.user_id=u.id
WHERE coalesce(u.department_id,'')<>coalesce(s.department,'') OR coalesce(s.department,'')<>coalesce(sd.department,'');

-- duplicate faculty assignments
SELECT faculty_id,class_id,subject_code,count(*) FROM faculty_assignments WHERE is_active GROUP BY 1,2,3 HAVING count(*)>1;
```

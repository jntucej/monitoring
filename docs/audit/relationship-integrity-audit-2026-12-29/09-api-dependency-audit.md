# API DEPENDENCY AUDIT — academic relationship surface

## Endpoints read/writing academic relationships (live, static)

### Reads (roster / schedule / state)
| Endpoint | Relationship used | Filter key | Defect |
|---|---|---|---|
| `GET /api/faculty/my-classes` | `faculty_assignments` + `classes.class_teacher_id` | caller's faculty_id | OK |
| `GET /api/faculty/my-class/[id]` | roster derived: `users.department_id = classes.department_id AND sd.year AND sd.section` | class's dept/year/section | D-002, D-022, D-007 |
| `GET /api/faculty/attendance/roster` | same derivation **but** `sd.department` + section COALESCE 'A' + `u.deleted_at IS NULL` | class's dept/year/section | D-002 (differs from my-class) |
| `GET /api/faculty/state` | `faculty_assignments`, `class_periods`, `classes` | caller's classes | D-028 (NULL-faculty periods excluded silently) |
| `GET /api/faculty/attendance/upcoming` | `class_sections` (NOT `classes`!) + `class_rosters` | formal section model | D-004/D-005 parallel model |
| `GET /api/classes` (admin) | `classes` | all | — |
| `GET /api/faculty` (admin) | `users` role=faculty | all | department may be NULL (15) |

### Writes
| Endpoint | Writes | Missing propagation |
|---|---|---|
| `POST /api/faculty-assignments` | `faculty_assignments` only | no cache invalidation (D-011); no dept-consistency check (D-008) |
| `PATCH /api/faculty-assignments/[id]` | `faculty_assignments` | same |
| `POST /api/admin/faculty-wirings` | `subject_faculty_wirings` (0 rows) — **third** faculty-relationship table | unused by any roster read |
| `POST /api/admin/imports/students/commit` | `class_rosters` | not read by faculty UIs (D-009) |
| `POST /api/faculty/attendance/take` | `attendance_records` (class_id + period_no since this session) | period_no never read back (D-021) |

## Inconsistent-identifier confirmations across these APIs
- `my-class` and `attendance/roster` both "find students of class X" but join **different department columns** (`users.department_id` vs `student_details.department`) and handle empty section differently — same input, two candidate sets (D-002).
- `attendance/upcoming` works on `class_sections` (formal model, 2 rows) while `my-classes`/`my-class` work on `classes` (operational, 29 rows) — a class in `classes` with no `class_sections` row never appears in "upcoming" (D-004).
- The admin assignment console lists faculty via `GET /api/faculty` (role='faculty', department possibly NULL) and classes via `GET /api/classes` — there is **no** UI-side enforcement that the chosen faculty's department matches the chosen class's department before `POST /api/faculty-assignments` (D-008); the server does not check either.

## Response-surface defects
- `my-class/[id]` returns roster `[]` (not an error) when the department form mismatches (D-022) — the UI shows "0 students / no roster" with no "department identifier mismatch" diagnostic; silent empty state.
- `attendance/roster` returns `present/absent/unmarked` counts derived from `attendance_records` filtered **only by class_id + date range**, not period_no — multi-period days are conflated.

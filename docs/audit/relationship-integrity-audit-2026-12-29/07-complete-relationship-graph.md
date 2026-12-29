# COMPLETE RELATIONSHIP GRAPH — CEJOS academic backbone
All relationships below are source-backed (live `pg_class`/`pg_constraint` + route reads). PK/FK as enforced by the DB unless noted.

## A. Identity / People
| # | Relationship | Table / mechanism | PK | FK | Cardinality | Mandatory |
|---|---|---|---|---|---|---|
| A1 | user ↔ student | `users` (role='student') | users.id | students.id = users.id (confirmed 1:1 by value, **no FK constraint**) | 1:1 | optional |
| A2 | user ↔ student_details | `student_details` | user_id | student_details.user_id → users.id (FK) | 1:0..1 | **optional (9 students have none)** |
| A3 | student_details.hostel | student_details.room_id | — | room_id → hostel_rooms.id | N:1 | optional |
| A4 | user ↔ guardian | student_details.guardian_id | — | guardian_id → users.id | N:1 | optional |
| A5 | user.warden scope | users.assigned_hostel (TEXT), users.supervised_locations (array) | — | none (free text) | 1:N | optional |

## B. Academic structure
| # | Relationship | Table | PK | FK | Notes |
|---|---|---|---|---|---|
| B1 | department ↔ class | classes | classes.id | **classes.department_id → NO FK** (TEXT, codes like 'CSE') | D-022 |
| B2 | class ↔ class_teacher | classes.class_teacher_id | — | → users.id | optional; 26/29 active classes NULL |
| B3 | class ↔ incharge | classes.class_incharge_id | — | → users.id | optional |
| B4 | class_sections (formal model) | class_sections | section_id | class_in_charge_id, hod_id → users.id | **separate from classes** |
| B5 | course_offerings ↔ sections | course_enrollments / timetable_slots | — | section_id → class_sections.section_id, offering_id → course_offerings | formal model, 6 rows |

## C. Faculty ↔ Class
| # | Relationship | Table | PK | FK | Cardinality |
|---|---|---|---|---|---|
| C1 | faculty → class (subject) | faculty_assignments | id | faculty_id→users, class_id→classes, unique(faculty_id,class_id,subject_code) | M:N, 12 rows |
| C2 | faculty → course offering | teaching_assignments | id | user_id→users, course_offering_id (TEXT, **no FK to course_offerings.id** which is TEXT too) | M:N, **0 rows** |
| C3 | period → class + faculty | class_periods | id | class_id→classes, faculty_id→users, unique(class_id,day_of_week,period_no) | 49 rows (42 SCHEDULED, 6 NULL faculty) |
| C4 | faculty profile | faculty_profiles | — | user-scoped | optional |

## D. Student ↔ Class (membership)
| # | Relationship | Table | PK | FK | Cardinality | Status |
|---|---|---|---|---|---|---|
| D1 | student in section (import) | class_rosters | id | student_id→students, section_id→class_sections.section_id, unique(section_id,student_id,enrolled_at) | M:N, 1524 live | **NOT read by faculty routes** |
| D2 | student in class (derived) | users.department_id + student_details.year/section | — | implicit, **no table** | M:N (derived) | what faculty UI actually reads |
| D3 | student_details.class_id | student_details | — | → classes.id | 1530 set, **unused by roster paths** |

## E. Hostel
| # | Relationship | Table | FK | Notes |
|---|---|---|---|---|
| E1 | room → building | hostel_rooms.building_id | → hostel_buildings.id | 1 room / 2 buildings |
| E2 | student → room | hostel_room_allotments.student_id | → users.id | **1 row total** |
| E3 | student hostel flag | students.hostel_block, student_details.hostel_block, users.assigned_hostel | none (TEXT) | 3-way free text, 98% NULL |

## F. Attendance
| # | Relationship | Table | FK | Notes |
|---|---|---|---|---|
| F1 | attendance → person/class/period | attendance_records | class_id→classes, person_id→users | dedupe_key = person-day, period_no written not read |

## Identifier inconsistencies (confirmed)
- **D-022 classes.department_id is a TEXT code** ('CSE','IT') while `users.department_id` is mostly a UUID (`1ef2420e-…` for the IT test class) — joins that compare `classes.department_id = users.department_id` silently mismatch across the DB unless the class stores the literal code the students use. Live data: 27 of 29 classes use code strings; 2 use UUIDs; **students are stored under codes**, so the two UUID-dept classes have **zero students**.
- `student_id` vs `user_id` vs `person_id`: same `users` PK under three names (class_rosters.student_id, class_periods… attendance_records.person_id, faculty_assignments.faculty_id).
- `class_id` (classes) vs `section_id` (class_sections) vs `student_details.class_id`: three "which class" identifiers, no cross-FK.

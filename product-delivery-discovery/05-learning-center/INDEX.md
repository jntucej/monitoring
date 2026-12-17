# Learning & Training Center — VERIFIED (completion-tracking present; academic-adjacent)

**Status:** VERIFIED. The repo *does* contain learning-progress + completion-tracking data models (assignments, goals, achievements, knowledge docs). What is absent is a marketing-style "tutorials/exercises" content library — that is a content-authoring surface, not a missing data model. The completion/progress records the module asks for (module 10 "completion records") are present.

## Completion-tracking data models (concrete)
- **Assignments + submissions** (`20270116000001_marks_exams_fees_library.sql`, reaffirmed in `20270128000001_academic_subsystem.sql` + `20270129000009_class_confirmation_and_assignments.sql`):
  - `assignments.status IN ('OPEN','CLOSED','GRADED','CANCELLED')`
  - `assignment_submissions` (student work), `assignment_reminder_markers`
  - confidence HIGH.
- **Personal goals** (`public.personal_goals`):
  - `target_value`, `current_value`, **`is_completed BOOLEAN DEFAULT FALSE`**, **`completed_at TIMESTAMPTZ`**, `notes` — a genuine completion-record field.
  - confidence HIGH.
- **Achievements** (`achievement_definitions`, `achievement_templates`, `user_achievements`) — earned-badge records.
  - source: `src/app/api/campus/achievements/route.ts` (earned-only display) + CREATE TABLE grep; confidence HIGH.
- **Recap** (`/campus/recap` route) — periodic learning/recap surface.
  - source: `src/app/api/campus/recap/route.ts`; confidence HIGH.

## Knowledge / reference content (feeds a training center)
- `campus_knowledge_docs` (`20261013000000_campus_retention.sql:102`), `confirmed_knowledge`, `institutional_knowledge_chunks` (`20270131000051`), `knowledge_chunks` (`20271130000001_missing_kernel_tables.sql:70`), `class_knowledge_clusters`.
  - confidence HIGH.
- `docs/kb/{general,student,sysadmin,warden}` — operator/user knowledge base.
  - confidence HIGH.

## Course/curriculum engine (the "training" structure)
- Course registration engine: `course_offerings`, `student_course_registrations`, `course_enrollments`, `course_prerequisites`, `class_sections`, `section_memberships` (auto-grouping by submitted_at ASC + cgpa DESC).
  - source: `docs/universityos-gap-report.md` "course registration engine ... Exists"; confidence HIGH.
- `academic_branches`, `academic_programs`, `academic_semesters`, `academic_years`, `academic_regulations`.
  - source: CREATE TABLE grep; confidence HIGH.

## Academic (non-training) status enums observed (for completeness)
`exam_type INTERNAL|EXTERNAL|CONTINUOUS`; marks `DRAFT|SUBMITTED|LOCKED|PUBLISHED`; fees `DUE|PARTIAL|PAID|WAIVED`; scholarships `APPLIED|APPROVED|DISBURSED|REJECTED|EXPIRED`; library `ISSUED|RETURNED|OVERDUE|LOST`.
  - source: `20270116000001_marks_exams_fees_library.sql`; confidence HIGH.

## What is NOT present (recorded as content, not data model)
- No authored "tutorials / demonstrations / exercises" content library (the `project-demonstration/` dir is demo-capture artifacts, not a self-serve L&D library).
  - searched: `docs/**` + `src/app/**` for tutorial/exercise/assessment *content* → none; `database/migrations/*` for a training-module table → none.
  - confidence HIGH that authored L&D *content* is absent, while the completion/progress *data model* is present.

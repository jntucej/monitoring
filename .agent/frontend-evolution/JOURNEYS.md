# JOURNEYS

## J1 — Faculty marks: class sheet → student history
- **Persona:** Faculty
- **Goal:** Inspect one student's marks across the current exam window.
- **Context preserved:** Breadcrumbs (Workbench / CIE Marks / Student); exam window (classId, subject, examType, academicYear, term) carried in the URL.
- **Return path:** "Back to class sheet" + breadcrumb link.
- **States:** loading, empty ("No marks…"), error (amber), no-permission (class not assigned).
- **Next step:** Back to sheet; edit scores.
- **Acceptance:** deep link reproduces the exact student + window; refresh keeps context.
- **Status:** complete.

## J2 — Faculty mentees: cohort → mentee summary
- **Persona:** Faculty (mentor)
- **Goal:** Review attendance, SGPA, registration and risk for one mentee.
- **Context preserved:** Breadcrumbs (Workbench / Mentees / Student).
- **Return path:** "Back to mentees" + breadcrumb.
- **States:** loading, error, not-found (not in cohort).
- **Next step:** Open class attendance or CIE marks.
- **Acceptance:** summary matches the cohort list; no invented note history.
- **Status:** complete.

## J3 — Assignments / materials: URL-backed filters
- **Persona:** Faculty
- **Goal:** Filter the collection and keep the filter on refresh/share.
- **Context preserved:** `?status=` / `?class=` in the URL.
- **Next step:** Create/publish.
- **Status:** complete.

## J4 — Assignment detail (planned)
- **Blocked by:** no per-student submissions endpoint (`API_GAPS.md` GAP-01).
- **Frontend-only fallback:** detail with metadata + submission count + explicit gap note.
- **Status:** planned.
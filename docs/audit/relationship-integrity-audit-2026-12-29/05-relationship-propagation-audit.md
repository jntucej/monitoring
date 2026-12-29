# 05 — Relationship Propagation Audit

## Confirmed defects

### D-011 (High, re-confirmed) — Assignment mutations don't invalidate dependent caches
- `POST /api/faculty-assignments` writes the row and audits; the **client** takes-attendance page only calls `invalidateApiCache("/api/faculty/attendance")` on *save attendance* (`take/page.tsx:151`), not after any assignment change.
- `useApiResource` TTL is 15–30s and there is no event bus; a HOD who assigns a faculty to class X must wait for TTL expiry or manual refresh before the faculty's `useMyClassesFocus` / `useFacultyState` (both `ttlMs: 30_000`) shows class X. Symptom: "assigning faculty does not reliably propagate."

### D-019 (High) — No trigger/cron reconciles `class_rosters` ↔ `student_details`
- Enrollment lives in `class_rosters` (1524 rows, import-driven) while faculty UIs read `student_details.department/year/section`. 19 students have **no** `class_rosters` row, and no code path found that moves a student between classes updates both tables together. Transfers are two manual, un-linked operations.

### D-020 (High) — Academic-year transitions are not propagated
- `classes.academic_year` (text) and `class_sections.academic_year` (varchar(16)) are independent columns; `student_details.year` is an integer. There is no single `academic_year` entity referenced by all three (I confirmed `academic_years` table exists but is not FK-referenced by these). A year rollover must update three unrelated column types in three tables with no constraint linking them.

### D-021 (Medium) — `attendance_records.period_no` written, never read back
- The take-attendance fix (this session) now sends `periodNo`; the roster/`my-class` read-backs still ignore it (D-002/D-006). Period-level attendance therefore cannot be distinguished from day-level in any report.

## What would be needed (repair-phase only, not performed)
1. After `POST /api/faculty-assignments` succeeds, client calls `invalidateApiCache(["/api/faculty/my-classes","/api/faculty/state"])` on the **assigned faculty's** device (needs a notification/event — currently none).
2. A single `class_membership` source (either make `class_rosters` authoritative and read it everywhere, or drop it and keep `student_details`) + migration to backfill the 19 missing rows.
3. FK `academic_years` + migration to unify the three year representations.
4. Add `period_no` to roster read-backs and reports.

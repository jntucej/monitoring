# RELATIONSHIP AUDIT SUMMARY — CEJOS Academic Relationship & Integration Integrity Audit

Date: 2026-12-29 · Boundary: read-only (no services started, no writes, no migrations, no source edits; live-DB **read-only** queries only)

## A. Total relationships discovered
**31** relationship edges across 7 families (identity/people, academic structure, faculty↔class, student↔class, hostel, attendance, formal-section model). Full table: `07-complete-relationship-graph.md`.

## B. Total APIs inspected
**~24** academic-related routes traced (read + write): `faculty/my-classes`, `faculty/my-class/[id]`, `faculty/attendance/{take,roster,upcoming}`, `faculty/state`, `faculty-assignments` (+`[id]`), `admin/faculty-wirings`, `admin/imports/students/commit`, `admin/auto-assign/apply`, `course_enrollments`, `timetable-slots`, `faculty`, `classes`, hostel-manager/caretaker reads, mess/night-roll crons.

## C. Total frontend components inspected
**~14**: `useFacultyState`, `useMyClassesFocus`, `useApiResource` (cache), `ClassRoster`, `faculty/attendance/take` page, `faculty/marks`, `faculty/schedule`, `faculty/periods/[periodNo]`, `(admin)/admin/faculty-assignments`, `(sysadmin)/sysadmin/faculty-assignments`, admin/classes lifecycle, hostel shells, OIE shell, login form (refetch path).

## D. Total DB tables + constraints inspected
**~45** tables; DDL, FKs, unique/indexes, RLS policies, live row counts for the academic backbone (`classes`,`class_rosters`,`faculty_assignments`,`teaching_assignments`,`subject_faculty_wirings`,`student_details`,`students`,`users`,`class_periods`,`class_sections`,`course_offerings`,`course_enrollments`,`attendance_records`,`hostel_rooms`,`hostel_buildings`,`hostel_room_allotments`,`departments`,`academic_years`).

## E. Confirmed defects
**22** — D-001, D-002, D-003, D-004, D-005, D-006, D-009, D-010, D-012, D-013, D-014, D-016, D-017, D-021, D-022, D-023, D-024, D-025, D-026, D-027, D-028, D-029. (D-010 and D-027 both CONFIRMED but count as two distinct findings.)

## F. Likely defects
**7** — D-007, D-008, D-011, D-015, D-018, D-019, D-020.

## G. Unverified
**0** findings (all 29 have a status). The 4 items previously listed under "UNVERIFIED" (BLOCKED-1…4) are **verification limitations on specific claims, not findings**, and are counted separately.

## H. Blocked investigations
**4** — BLOCKED-1…4 (each blocked by the no-runtime boundary; see `10-root-cause-register.md`).


## I. Five most serious architectural failures
1. **D-022 (Critical, CONFIRMED)** — department identifiers stored in two incompatible literal forms; text-equality join silently excludes students. **The confirmed primary root cause of the faculty→class→candidate failure.** IT 3A: 295 IT students → 5 resolved.
2. **D-012 (Critical, CONFIRMED)** — hostel allocation effectively unimplemented (1 row; free-text 98%-NULL block), so "hostel student" is a fragile flag, not a relationship.
3. **D-016 (Critical, CONFIRMED)** — RLS on `users`/`student_details` is `USING (true)` and the academic backbone has RLS off; all data visibility rests on API-layer checks alone.
4. **D-009 (High, CONFIRMED)** — an explicit enrollment table (`class_rosters`, 1524 rows) exists but is ignored by every faculty/HOD/attendance roster endpoint, which re-derive membership from `student_details`. Two sources of truth for one relationship.
5. **D-002 (High, CONFIRMED)** — two roster endpoints derive the *same* class roster from *different* columns/filters, so different modules show different student lists for the same class.

## Severity & verification totals (authoritative, from `10-root-cause-register.md`)
- **Total findings: 29** (D-001…D-029, all unique; no omissions or double-counts)
- **By severity:** Critical **3** (D-012, D-016, D-022) · High **15** · Medium **8** · Low **3** → 3 + 15 + 8 + 3 = **29** ✔
- **By verification status:** CONFIRMED **22** · LIKELY **7** · UNVERIFIED findings **0** → 22 + 7 = **29** ✔
- **Blocked verification items (NOT findings):** 4 (BLOCKED-1…4) — counted separately; they are limitations on specific claims, never added to the 29.

## J. Exact root cause of faculty → class → candidate loading
For the observed class (IT 3A, `0e2b…011`): `classes.department_id` stores UUID `1ef2420e-…` while ~290 IT students store the **code** `IT` in their department fields; the roster join is literal text equality, so 290 students are silently excluded and the class "has no students" to its 11 assigned faculty. This is **CONFIRMED** by live read-only queries.
**Caveat (per instruction §4.2):** normalizing D-022 alone does **not** fix all roster inconsistencies — it does not resolve D-002 (divergent paths), D-009 (ignored `class_rosters`), or D-026 (19 students missing enrollment rows). Those must be addressed together.

## K. Dependency-ordered repair plan
See `11-recommended-repair-plan.md`: Phase 0 (data backfill + department normalization) → Phase 1 (canonical enrollment convergence + FKs + cross-dept validation + cache invalidation) → Phase 2 (RLS, last, security-sensitive, separately authorized) → Phase 3 (hostel, attendance-period, academic-year, NOT-NULL cleanups).

## L. Exact files / DB objects to modify (separately authorized)
- New migrations under `database/migrations/` (dept normalization, `students→users` FK, `class_rosters` backfill, RLS policies, academic-year unification).
- Backend: `src/app/api/faculty/my-class/[id]/route.ts`, `…/attendance/roster/route.ts`, `…/state/route.ts`, `faculty-assignments/route.ts` + `[id]`, `admin/imports/students/commit/route.ts`, `src/lib/resource-library/permissions.ts`.
- Frontend: `src/app/(admin)/admin/faculty-assignments/page.tsx`, `src/app/faculty/attendance/take/page.tsx`, `src/hooks/useMyClassesFocus.ts`, `src/hooks/useApiResource.ts`.
- DB: `pg_policies` for `users`,`student_details`,`classes`,`faculty_assignments`,`class_rosters`,`attendance_records`.

## M. Regression-test matrix (design only; not executed)
| # | Scenario | Asserts | Defect guarded |
|---|----------|---------|----------------|
| T1 | Class + 2 students, empty-section and normal | my-class and attendance/roster return the **same** set | D-002 |
| T2 | Faculty + active `faculty_assignments` row for a class | `my-class/[id]` 200 + roster; unassigned faculty 403 | D-007/D-003 |
| T3 | Faculty dept X assigned to class dept Y | API rejects or explicitly flags cross-dept | D-008 |
| T4 | Two students, one with missing `student_details` | Both surface in roster (or explicit diagnostic) | D-001 |
| T5 | Student in `class_rosters` but not derived match (and inverse) | One authoritative source; agreement asserted | D-009/D-026 |
| T6 | Department stored as code vs UUID for same dept | join matches regardless of literal form | D-022 |
| T7 | `POST /api/faculty-assignments` then refetch faculty queries | cache invalidated / fresh roster | D-011 |
| T8 | Warden with `assigned_hostel` set | sees exactly that hostel's students | D-015 |
| T9 | `class_periods` with NULL faculty | excluded from faculty schedule, no error | D-028 |
| T10 | RLS: non-privileged caller reads `users`/`student_details` | only their scoped rows | D-016 |

## Observed facts vs proposed decisions
- **Observed (CONFIRMED, read-only):** all row counts, FK/index/RLS state in §A–D, the two-form department identifier mismatch, the two divergent roster queries, `class_rosters` being read by no roster endpoint, RLS `USING(true)`.
- **Proposed (NOT decided):** canonical enrollment model (`class_rosters` vs `student_details`), canonical department identity, whether to retire the 0-row faculty models, RLS design, academic-year unification. These are recorded in `11` and await your sign-off.

## The open architectural question (your §5)
> Do you want CEJOS to treat `class_rosters` as the permanent source of truth for student class membership, with all faculty, HOD, and attendance modules consuming that same enrollment relationship?

**Answer recorded, not implemented:** the evidence favors it (it is the only *explicit* enrollment store), but it is gated on (1) backfilling the 19 missing + 1451 NULL-section rows, and (2) a decision on the `class_rosters` vs `class_sections` formal model. If `class_rosters` is adopted, `student_details` becomes a denormalized convenience; if not, D-022 department normalization is the critical path. **Recommendation:** run a separate repair-design review on this single decision before authorizing any migration.

## Acceptance
All 12 requested deliverables present and internally consistent (see `INDEX` below). Findings numbering reconciled in `10-root-cause-register.md` (D-001…D-029, unique, cross-referenced; D-010≡D-027 deduped). No repair implemented. No service or runtime touched.

## INDEX (12 deliverables)
1. `RELATIONSHIP_AUDIT_SUMMARY.md` (this file)
2. `07-complete-relationship-graph.md`
3. `08-database-integrity-audit.md`
4. `09-api-dependency-audit.md`
5. `02-faculty-class-student-trace.md` (+ frontend data flow folded in)
6. `05-relationship-propagation-audit.md`
7. `03-hostel-student-relationship-audit.md`
8. `04-role-permission-visibility.md`
9. `06-test-coverage-gaps.md`
10. `10-root-cause-register.md`
11. `11-recommended-repair-plan.md`
12. `01-initial-findings.md` (data-model baseline + first findings)
Frontend data-flow audit content: consolidated into `02` (hooks/pages) and `09` (API↔UI mapping).

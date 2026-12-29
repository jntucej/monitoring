# 11 — RECOMMENDED REPAIR PLAN (design + dependency order; NOT implemented)

This is a planning document only. No migration, schema, source, or data change is authorized here. Each step lists the exact objects that **would** be touched in a separately-authorized repair phase.

## Architectural decisions required BEFORE any migration (your three)
- **A. One canonical academic enrollment relationship.** Decision needed: make `class_rosters` the single authoritative enrollment table, OR make `student_details`/`(department,year,section)` derivation canonical. **This audit does not silently choose** — the consequences of each are documented below (§ Authoritative-model consequences).
- **B. One canonical department identity.** Introduce `departments` as the reference; store stable department IDs in `classes`/`users`/`students`/`student_details`; treat `department` **codes** as display attributes, not interchangeable FK values. Add an FK.
- **C. Independent hostel allocation.** A student's academic visibility must not depend on any hostel flag/room; hostel is a separate optional relationship.

## Dependency-ordered repair plan

### Phase 0 — Data-quality backfill & integrity (blocks everything else; no schema redesign needed yet)
1. Backfill `student_details` for the 9 students lacking it (D-001/D-026 family) — or explicitly retire the 8 QA/smoke rows and keep only real ones. **DB objects:** `student_details` INSERTs.
2. Backfill `class_rosters` for the 19 students missing an enrollment row (D-026). **DB object:** `class_rosters` INSERTs.
3. Normalize department identifiers (D-022/D-023/D-029): pick code-or-UUID for every `classes.department_id`, `users.department_id`, `students.department`, `student_details.department`; reconcile the 2 UUID-dept classes to the form their students use. **DB objects:** those 4 columns; mapping via `departments`.
> Effect: IT 3A roster immediately resolves its ~295 students once both sides use the same literal. This is a **data** fix, not a schema fix.

### Phase 1 — Canonical enrollment decision + convergence (after Phase 0)
1. Decide the authoritative model (A). Then converge the two divergent roster paths (D-002) onto it: `GET /api/faculty/my-class/[id]` and `GET /api/faculty/attendance/roster` must use one derivation.
2. Add an FK `classes.department_id → departments.id` (D-023) only after Phase 0 normalization.
3. Decide `class_rosters.section_id` NULL handling (D-005/D-010/D-027): either backfill section linkage or drop the column / change the unique constraint.
4. Retire or wire the 0-row parallel faculty models `teaching_assignments` / `subject_faculty_wirings` (D-004) — deprecate the unused one so there is a single live faculty↔class source.
5. Add server-side cross-dept validation on `POST /api/faculty-assignments` (D-008).
6. Client: invalidate `/api/faculty/my-classes` + `/api/faculty/state` after assignment mutations (D-011).

### Phase 2 — Security-sensitive RLS (separately authorized, per D-016)
1. Replace `USING (true)` on `users`/`student_details` with scoped policies; keep `gate_app` service-role bypass only where a service role legitimately needs it. **DB objects:** new `pg_policies` for `users`,`student_details`; optionally enable RLS on `classes`,`faculty_assignments`,`class_rosters`,`attendance_records` (D-017).
2. This requires the GUC/role context (`app.current_user_role`) to be set on every query path — verify the `query()` helper always sets it (BLOCKED-1). Do this last because it can silently lock out legitimate reads if any caller path misses the GUC.

### Phase 3 — Secondary models (independent, lower risk)
1. Hostel (D-012/D-013/D-014/D-015): pick one hostel identity with an FK to `hostel_buildings`/`hostel_rooms`; keep it optional; align `users.assigned_hostel` and `student_details.hostel_block` to that one source.
2. Attendance period (D-021): read `attendance_records.period_no` back in reports.
3. Academic year (D-020): unify the three representations via an `academic_years` entity with FKs.
4. `class_periods.faculty_id` NOT NULL + backfill the 6 nulls (D-028).
5. `faculty_assignments.subject_code` referential integrity (D-024).

## Authoritative-model consequences (documented, NOT decided)
- **If `class_rosters` is chosen as the enrollment source of truth:** faculty/HOD/attendance endpoints all switch to read it; the 19 missing rows + 1451 NULL `section_id` must be backfilled first (Phase 0/1); `student_details.department/year/section` becomes a denormalized convenience, not the membership source. Consequence: membership is explicit, auditable, and survives a student's `student_details` edits; cost: a large backfill and a migration of every roster reader.
- **If `student_details` (department/year/section) remains the source:** `class_rosters` is retired or repurposed; the D-022 department normalization is the critical path; membership is implicit (derived), which is why the identifier mismatch silently drops students — it stays fragile to any identifier drift.
- **This audit recommends neither; it records the decision is pending your architectural sign-off (your question §5).**

## Exact affected files (would be modified in a repair phase)
- **Migrations/SQL (new):** `database/migrations/` — department normalization, `students→users` FK, `class_rosters` backfill, RLS policies, academic-year unification.
- **Backend:** `src/app/api/faculty/my-class/[id]/route.ts`, `src/app/api/faculty/attendance/roster/route.ts`, `src/app/api/faculty/state/route.ts`, `src/app/api/faculty-assignments/route.ts` (+`[id]`), `src/app/api/admin/imports/students/commit/route.ts`, `src/lib/resource-library/permissions.ts`.
- **Frontend:** `src/app/(admin)/admin/faculty-assignments/page.tsx`, `src/app/faculty/attendance/take/page.tsx`, `src/hooks/useMyClassesFocus.ts`, `src/hooks/useApiResource.ts` (invalidation).
- **DB roles/policies:** `pg_policies` for `users`,`student_details`,`classes`,`faculty_assignments`,`class_rosters`,`attendance_records`.

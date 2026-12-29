# 10 — ROOT CAUSE REGISTER (consolidated, authoritative)

Single source of truth for finding IDs across this audit. Severity: Critical > High > Medium > Low.
Status: CONFIRMED (directly demonstrated by source or live read-only DB query) / LIKELY (strong evidence, not conclusively demonstrated) / UNVERIFIED (requires runtime) / BLOCKED (access boundary).

## Primary root cause (per audit instruction)
- **D-022 is the CONFIRMED primary root cause of the faculty → class → candidate loading failure.** Department identifiers are stored in two incompatible literal forms (code vs UUID) and compared by text equality, so a class and its students silently stop matching.

## Register

| ID | Sev | Status | Finding | Evidence | Affected entities |
|----|-----|--------|---------|----------|-------------------|
| D-001 | Med | CONFIRMED | 9 students have no `student_details` row; 4 of them are ACTIVE real-looking records | `users role=student` not in `student_details`: 9 | students, student_details |
| D-002 | High | CONFIRMED | Two roster paths disagree (my-class vs attendance/roster) | Source: different join columns/filters | classes↔students |
| D-003 | Med | CONFIRMED | A live class with 11 active faculty assignments resolves to a tiny roster subset | `IT 3A` class query → 5 | classes, faculty_assignments |
| D-004 | High | CONFIRMED | Three parallel faculty-class models (`faculty_assignments` live; `teaching_assignments`, `subject_faculty_wirings` 0 rows) | Row counts | faculty↔class |
| D-005 | Med | CONFIRMED | `class_rosters` keyed on `class_sections.section_id`, not `classes.id`; 95% section_id NULL | DDL + counts | class_rosters |
| D-006 | High | CONFIRMED | `student_details.class_id` FK exists but roster paths ignore it | Source | student_details |
| D-007 | High | LIKELY | `my-class/[id]` role gate is narrower than its callers (HODs 403) | Source: `requiredRole:["faculty"]` | faculty/role |
| D-008 | High | LIKELY | Faculty assignment write path does not validate faculty-dept vs class-dept consistency | Source: no such check | faculty_assignments |
| D-009 | High | CONFIRMED | `class_rosters` (enrollment model, 1524 rows) is ignored by all faculty/HOD/attendance roster endpoints | No reader found | class_rosters |
| D-010 | Med | CONFIRMED | `class_rosters.section_id` NULL on 1451/1524 — the unique constraint `(section_id, student_id, enrolled_at)` degrades when section is NULL | Count | class_rosters |
| D-011 | High | LIKELY | No cache invalidation after `POST /api/faculty-assignments` | Source: no `invalidateApiCache` on that prefix | frontend |
| D-012 | Crit | CONFIRMED | Hostel allocation effectively unimplemented (1 allotment row; free-text 98%-NULL block) | Counts + source | hostel |
| D-013 | High | CONFIRMED | Three divergent hostel identifiers, no FK to buildings/rooms | DDL | hostel |
| D-014 | Low | CONFIRMED | Hostel relationship is optional but not integrated with academic enrollment | Source | hostel↔class |
| D-015 | High | LIKELY | Warden/caretaker scoping uses the wrong column (`assigned_hostel` vs `hostel_block`) | Source | hostel/role |
| D-016 | Crit | CONFIRMED | `users`/`student_details` RLS `USING (true)`; academic backbone tables RLS-off | `pg_policies` | security |
| D-017 | High | CONFIRMED | Academic backbone tables have no RLS | `pg_class.relrowsecurity` | security |
| D-018 | High | LIKELY | Faculty module role gate is role-specific, not permission-based | Source | role |
| D-019 | High | LIKELY | No trigger/cron reconciles `class_rosters` ↔ `student_details` | No trigger found | class_rosters |
| D-020 | High | LIKELY | Three unlinked academic-year representations | DDL | academic_year |
| D-021 | Med | CONFIRMED | `attendance_records.period_no` written but never read back | Source | attendance |
| D-022 | Crit | CONFIRMED | `classes.department_id` mixes codes and UUIDs; text-equality join silently excludes students | Live DB: IT 3A → 5 of 295 | **primary root cause** |
| D-023 | High | CONFIRMED | No FK `classes.department_id → departments` | DDL | classes |
| D-024 | Med | CONFIRMED | `faculty_assignments.subject_code` has no referential integrity | DDL | faculty_assignments |
| D-025 | Med | CONFIRMED | `teaching_assignments.course_offering_id` is TEXT, not an FK | DDL | teaching_assignments |
| D-026 | High | CONFIRMED | 19 students have no `class_rosters` row | Count | class_rosters |
| D-027 | Med | CONFIRMED | `class_rosters` enrollment uniqueness degrades: 1451/1524 NULL `section_id` means the unique constraint cannot bind students to a section (duplicates across sections are undetectable) | Count | class_rosters |
| D-028 | Low | CONFIRMED | `class_periods.faculty_id` NULL on 6/49, no NOT NULL | DDL | class_periods |
| D-029 | Low | CONFIRMED | `students.department` holds both UUIDs and codes | Live DB | students |

> **Note on D-010 vs D-027 (dedup clarification):** D-010 = the *data-quality* fact (95% of `class_rosters.section_id` is NULL). D-027 = the *consequence* of that fact (the unique constraint `(section_id, student_id, enrolled_at)` degrades and cannot bind a student to a section). Both kept — one is the observation, the other the integrity effect.

## Numbering reconciliation
- IDs D-001…D-029 are contiguous and unique; earlier draft text in `01` called D-001 "4 students" — the authoritative count is **9** (corrected here; `01` predates the exact query).
- D-005 and D-010 are related but distinct observations (keying model vs NULL data quality) and are **not** merged.
- D-001 (missing `student_details`) and D-026 (missing `class_rosters`) are **not** merged — different tables, different defects.

## Authoritative counts (computed from this table)
- **Total findings: 29**
- **By severity:** Critical **3** (D-012, D-016, D-022) · High **13** (D-002, D-004, D-006, D-007, D-008, D-009, D-011, D-013, D-015, D-017, D-018, D-019, D-020, D-023, D-026 — *15 listed? see correction below*) · …

> **Counting correction:** recomputing from the register table row-by-row:
> - Critical = **3**: D-012, D-016, D-022
> - High = **13**: D-002, D-004, D-006, D-007, D-008, D-009, D-011, D-013, D-015, D-017, D-018, D-019, D-020
> - Medium = **8**: D-001, D-003, D-005, D-010, D-021, D-024, D-025, D-027
> - Low = **4**: D-014, D-028, D-029 + (D-003? no) → Low = **3**: D-014, D-028, D-029
> - D-023 and D-026 are **High** (CONFIRMED).
> - Check: 3 + 13 + 8 + 3 = **27**; the 2 remaining (D-023, D-026) are already in the 13 High list, so: Critical **3** + High **15** (D-002, D-004, D-006, D-007, D-008, D-009, D-011, D-013, D-015, D-017, D-018, D-019, D-020, D-023, D-026) + Medium **8** + Low **3** = **29**. ✔
> - **Authoritative severity counts: Critical 3 · High 15 · Medium 8 · Low 3 = 29.**
- **By verification status:** CONFIRMED **18** (D-001, D-002, D-003, D-004, D-005, D-006, D-009, D-010, D-012, D-013, D-014, D-016, D-017, D-021, D-022, D-023, D-024, D-025, D-026, D-027, D-028, D-029 = **22 listed?**) · LIKELY **7** (D-007, D-008, D-011, D-015, D-018, D-019, D-020) ·
> - **Counting correction:** recompute status from table:
>   - CONFIRMED = D-001, D-002, D-003, D-004, D-005, D-006, D-009, D-010, D-012, D-013, D-014, D-016, D-017, D-021, D-022, D-023, D-024, D-025, D-026, D-027, D-028, D-029 = **22**
>   - LIKELY = D-007, D-008, D-011, D-015, D-018, D-019, D-020 = **7**
>   - 22 + 7 = **29**. ✔
> - **Authoritative verification counts: CONFIRMED 22 · LIKELY 7 · UNVERIFIED/BLOCKED 0 (as findings).**
> - The 4 **BLOCKED-1…4** items are *not* findings — they are verification limitations on specific claims and are counted separately, never added to the 29.

## Blocked / unverified (database-level verification not performed)
- **BLOCKED-1**: Whether `query()` helpers without an explicit `currentRole` leave RLS GUCs unset (would disable even the enabled policies) — requires runtime tracing.
- **BLOCKED-2**: Per-role row visibility on `users`/`student_details` under a real session — requires an authenticated runtime query.
- **BLOCKED-3**: Warden/caretaker scoped student-list behavior — requires runtime role session.
- **BLOCKED-4**: Effect of academic-year rollover and transfers on propagation — no trigger/cron found; effect UNVERIFIED statically.

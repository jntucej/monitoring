# 06 — Test Coverage Gaps (static)

Existing relationship tests found:
- `tests/unit/staff-roster.test.ts`, `tests/unit/staff-roster-contract.test.ts`
- `tests/unit/class-assignment-capabilities.test.ts`
- `tests/gate/routes/admin-roster-list-route.test.ts`
- `tests/unit/notification-recipient-type.test.ts`

## Gaps
1. **No test that a faculty user assigned to a class via `faculty_assignments` sees the roster from `/api/faculty/my-class/[id]`** — the scope-guard path (class_teacher OR active `faculty_assignments` row) has no coverage I found; the existing `class-assignment-capabilities` test targets the capability engine, not the roster read.
2. **No test covering the two divergent roster queries** (my-class vs attendance/roster section-defaulting / `deleted_at` difference, D-002). A student with an empty section would surface in one and not the other — no test asserts equivalence of the two candidate sets for a synthetic class.
3. **No test that `class_rosters` and derived membership agree** (D-009): 19 students lack a `class_rosters` row; no reconciliation test exists.
4. **No cache-invalidation test** after `POST /api/faculty-assignments` (D-011) — no assertion that a dependent faculty query refetches.
5. **No RLS test** that the `gate_app` `users_gate_app_select=true` policy is bypassed for the wrong caller (it is `true`, so it can't fail — but the *absence of a scoped policy* is itself the finding, D-016; no test documents expected per-role row visibility on `users`/`student_details`).
6. **No test that a `faculty_assignments` row whose `faculty_id` has a *different* `department_id` than the class is rejected** (D-008) — the write path does not enforce department consistency.
7. **No test that hostel scoping (`assigned_hostel` vs `student_details.hostel_block`, D-015) keeps warden-visible students consistent.**
8. **No test that `class_periods` with `NULL faculty_id` (6 rows) are excluded from the faculty schedule** — `faculty/state` filters by `cp.faculty_id = $1`, so NULL rows are naturally excluded, but no regression test locks that in.

## What "passing tests" does NOT prove here
- `staff-roster` tests exercise the *contract* shape, not the two divergent SQL paths; passing them does not mean my-class and attendance/roster return the same set.
- TypeScript compilation success does not validate identifier consistency (e.g., `u.department_id` text vs `sd.department` text — both `string`, so tsc is silent on a type-mismatch that is actually a *semantic* mismatch).

## Proposed (not executed) integration scenarios
- Seed a class with 2 students: one with empty `sd.section`, one normal. Assert my-class roster and attendance/roster return the **same** 2 (or document the intended difference).
- Seed a faculty + active `faculty_assignments` row for a class; assert `GET /api/faculty/my-class/{id}` returns the roster as that faculty (200), and as an unassigned faculty (403).
- Assign a faculty from department X to a class in department Y; assert the API either rejects it or flags it cross-dept (D-008 behavior is currently "allow silently" — pick one and test it).

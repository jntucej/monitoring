# 02 — Faculty → Class → Student Trace (continuation)

## Confirmed: `my-class/[id]` roster query returns students when DB is consistent
- Class `0e2b…011` (IT 3A, dept `1ef2420e-…`): exact roster query returns **5 students** on live DB.
- The scope guard (`faculty_assignments` active row OR `class_teacher_id`) passes for the 10 assigned faculty.
- The earlier "0 students" observation was from a **stale/filtered view**, not the base query — i.e., when the API is called correctly with a valid faculty token, the roster loads.

## Defect D-007 (High) — `my-class/[id]` role gate is narrower than its callers
- `requiredRole: ["faculty"]` on the route, plus an in-handler check `role === "admin" || "sysadmin"` via the `x-user-role` header.
- `withAuthorization` overwrites `x-user-role` from the JWT (line 285 of `authorization.ts`), so that part is safe.
- BUT the handler's "admin bypass" only fires when `x-user-role` is `admin`/`sysadmin`; a **HOD** caller (who legitimately needs to view class rosters) is NOT in `requiredRole: ["faculty"]` and would 403 **before** the handler runs. So HODs cannot open `my-class` for any class they supervise. That is a data-visibility failure, not a data-integrity failure.

## Defect D-008 (High) — Faculty scope guard ignores department mismatch
- `my-class` scope check: caller is allowed if `class.class_teacher_id = caller` OR an **active** `faculty_assignments` row exists for (caller, class).
- The `faculty_assignments` POST (the write path) does **not** validate that the faculty's `users.department_id` matches the class's `department_id` — a HOD caller's department is only checked for their *own* assignment actions, not that the faculty being assigned belongs to the class's department. So a faculty from department X can be assigned to a department-Y class and will then "own" Y's roster. No department-consistency invariant exists on the relationship.

## Defect D-009 (Critical) — Two roster sources, only one has data
- `class_rosters` (1524 rows) is the **intended** enrollment table but is **not read** by any faculty/HOD roster endpoint. It is written by the import-commit + auto-assign paths.
- The live faculty roster reads **re-derive** membership from `student_details.department/year/section` (D-002). So if a student was enrolled into `class_rosters` for a class whose `(department, year, section)` differs from the student's `student_details` values, the student is in the roster table but **invisible** to the faculty UI.
- Conversely, a student whose `student_details` matches the class but was **never** imported into `class_rosters` shows in the faculty UI but has no enrollment record — attendance/registration/exports that read `class_rosters` will miss them.

## Defect D-010 (Medium) — `class_rosters.section_id` is 95% NULL
- 1451/1524 rows have `section_id = NULL`. The column points to `class_sections.section_id` (a *different*, formal academic model: regulation/program/branch/semester), not to `classes.id`. So even the "enrollment" table is mostly unlinked to the formal section model, and there is no FK forcing consistency.

## Frontend hook inspection
- `useMyClassesFocus` + `useApiResource("/api/faculty/my-class/{id}")` are the two fetch paths feeding the take-attendance / roster UIs. No cache invalidation on `faculty_assignments` mutation was found — after a HOD assigns a faculty to a new class, the faculty's `my-classes` list (cached 30s+) will not refresh until TTL expires, so "the class doesn't appear" immediately after assignment. This is the **propagation** gap (D-011).

## Defect D-011 (High) — No cache invalidation after assignment mutations
- `POST /api/faculty-assignments` succeeds (row written) but does **not** invalidate the `useMyClassesFocus` / `my-classes` / `my-class` query caches on the faculty's side. The dependent module (faculty dashboard) keeps showing the stale class list until manual refresh or TTL expiry. Observed symptom: "creating or assigning faculty does not reliably propagate the expected relationships."

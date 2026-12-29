# 04 — Role & Permission Visibility Audit (partial)

## RLS posture
- **App DB role is `gate_app`** (pool sets `SET ROLE gate_app` per-request with GUCs `app.current_user_id`, `app.current_role`, `app.current_user_role`).
- RLS enabled on: `users`, `student_details`, `hostel_rooms`, `teaching_assignments`, `faculty_profiles` (?).
- RLS **disabled** on: `classes`, `class_rosters`, `faculty_assignments`, `attendance_records`, `students`, `departments`, `class_sections`, `course_offerings`, `timetable_slots`, `hostel_room_allotments`.

## Confirmed defects

### D-016 (Critical) — `users` RLS is effectively `TRUE` for gate_app
- `users_gate_app_select` = `true` (no qual): any authenticated user context can read **all** users (students, faculty, admin PII). Row-level scoping of the people table is off; visibility is enforced (or not) purely at the API layer. A bug in any API's scoping filter leaks the entire user table.
- `student_details_gate_app_select` = `true` similarly — any caller sees all student details. Only the `sdetails_select_warden` policy (warden-scoped by `hostel_block`) provides real RLS, and it gates nothing else.

### D-017 (High) — Academic backbone tables have no RLS
- `classes`, `faculty_assignments`, `class_rosters`, `attendance_records`, `departments` are RLS-off. Data-visibility is 100% API-layer enforced. The `faculty_assignments` HOD scope check (`c.department_id = auth.departmentId`) is in-route, so a mis-scoped route (or the admin-bypass gap in `my-class`, D-007/D-008) silently exposes cross-department data.

### D-018 (High) — Faculty module role gate is role-specific, not permission-based
- `GET /api/faculty/my-class/[id]` has `requiredRole: ["faculty"]` — HODs, admins and sysadmins get 403 unless the in-handler bypass fires. Admins bypass via the `x-user-role` header check; HODs have **no path at all**. HOD dashboards that want a class roster must use a different endpoint (attendance/roster or admin routes), so the same class has two different read paths with different role gates and different filters (D-002). That is the "different modules resolving the same entities differently" symptom.

## Role-visibility matrix (as implemented, static)
| Capability | faculty | hod | admin/sysadmin |
|---|---|---|---|
| Own classes (my-classes) | self-scope | dept-scope | all |
| Class roster (my-class/[id]) | self-scope via faculty_assignments | **403** | bypass |
| Attendance roster (attendance/roster) | guarded | guarded | guarded |
| Assign faculty (POST faculty-assignments) | — | dept-scoped | bypass |
| View all users | via unscoped `users_gate_app_select` | same | same |

## Unverified / blocked
- Whether any API actually sets `app.current_role` before RLS-sensitive queries — the GUCs are set in `postgres.ts` only on the `query()` helper paths that pass `currentRole`; ad-hoc `query<...>(sql, params)` calls (used throughout faculty routes) may run **without** the RLS GUC, making even the enabled policies no-ops. UNVERIFIED without runtime tracing.

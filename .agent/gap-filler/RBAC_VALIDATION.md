# RBAC Validation — Faculty

## Authorization model

All faculty API routes enforce `requiredRole` server-side. Hiding a UI button
is not authorization.

| Endpoint | Method | Required role | Scope |
|----------|--------|-------------|-------|
| /api/faculty/assignments | GET | faculty, hod | Assigned classes only |
| /api/faculty/assignments | POST | faculty | Own classes only |
| /api/assignments/:id/confirm-complete | POST | faculty | Own assignment only |
| /api/assignments/:id/grade/:studentId | PATCH | faculty | Own assignment only |
| /api/assignments/:id/submit | POST | student | Own submission only |
| /api/faculty/marks | GET/POST | faculty | Assigned classes only |
| /api/faculty/marks/submit | POST | faculty, hod | Assigned classes only |
| /api/faculty/marks/correct | POST | addl_controller_academic, admin, sysadmin | Maker-checker |
| /api/exam/results/publish | POST | controller_examinations, admin, sysadmin | All classes |
| /api/student/marks | GET | student, parent, guardian, hod, admin, sysadmin | PUBLISHED only |
| /api/faculty/attendance/take | POST | faculty | Class teacher or active subject faculty |
| /api/faculty/attendance/lock | POST | faculty | Class teacher or active subject faculty |
| /api/faculty/attendance/amend | POST | faculty | Class teacher or active subject faculty |
| /api/faculty/attendance/roster | GET | faculty | Assigned classes only |
| /api/faculty/study-materials | GET | student, faculty, hod, dean, principal, admin, sysadmin | Students: own class match |
| /api/faculty/study-materials | POST | faculty, hod, admin, sysadmin | Own class only |
| /api/faculty/internal-exam/propose | GET/POST | faculty | Own proposals |
| /api/hod/exam-review | GET | hod | HOD scope |
| /api/faculty/mentees | GET | faculty | Own mentee assignments |
| /api/faculty/mentees/act | POST | faculty | Own mentees only |
| /api/faculty/bridge/reply | POST | faculty, hod, admin, sysadmin | Private-only category guard |
| /api/faculty/profile | GET | faculty | Own profile only |
| /api/faculty/my-classes | GET | faculty | Own assigned classes |
| /api/operator/my-schedule | GET | operator, worker | Strictly own userId: default home-gate post (auto-allocated when nowhere posted), next/upcoming security-shift post assignments, recurrent weekly duty pattern, recent shift days |
| /api/students/:id/overview | GET | admin, sysadmin, principal, vice_principal, hod, dean, supervisor | Strictly the target student only: identity (academic + hostel), 30-day attendance aggregate, config verdict, 14-day P/A/L timeline, 14-day IN/OUT movement + today presence + curfew violations, open complaints |
| /api/students | GET | admin, sysadmin, principal, vice_principal, supervisor, hod, faculty, guardian, parent | Directory for the per-student record navigation |
| /api/admin/presence | GET | admin, sysadmin, principal, vice_principal, hod, supervisor, hostel_manager | Live In/Out headcount by branch + hostel block, named roster (clickable who), + at-risk cohorts (in-hostel-not-in-class). Read-only |
| /api/student/mentor | GET | student | Own mentor row + own stats only; note content never serialised |
| /api/admin/workforce/attendance | GET | admin, sysadmin, principal, vice_principal, supervisor | Workforce roles only (no students/visitors/parents) |
| /api/admin/workforce/attendance | POST | admin, sysadmin, principal, vice_principal, supervisor | Target must be a workforce role; manual/correction flagged |
| /api/hod/workforce | GET | hod, admin, sysadmin, principal, vice_principal | HOD forced to `auth.departmentId`; oversight may pass `?department=` |

## Preserved security boundaries

- Faculty may not grade their own marks (maker-checker in marks/correct).
- Faculty may not grade assignments they don't own.
- Student can only see PUBLISHED marks (not DRAFT/LOCKED).
- Student can only submit their own assignment row.
- Bridge private-only categories never broadcast publicly.
- Attendance scope: class teacher OR active subject faculty assignment.

## Resolved gaps

- **Publish marks**: ✅ RESOLVED. UI page created at `/oie/marks-publish`. Added
  `controller_examinations` to OIE AuthGuard allowed roles (no RBAC policy
  change — only UI for existing role). No approval needed for UI-only addition.
- **Student materials page**: ✅ RESOLVED. UI page created at
  `/student/materials`. Reading study-materials already permitted student role.
  No RBAC change needed.
- **Workforce attendance**: ✅ ADDED. New `/api/admin/workforce/attendance`
  (GET/POST) is auth-gated to the workforce-management roles and rejects any
  target that is not a workforce role. Manual/correction rows are flagged
  (`is_manual` / `is_correction` / `original_log_id`) so the audit trail is
  preserved. No existing permission grant or role definition was changed.
- **HOD department workforce**: ✅ ADDED. `/api/hod/workforce` is scoped to
  the caller's own `department_id` for the HOD role — the `?department=` query
  param is ignored for HODs, so an HOD cannot read another branch's roster.
  Oversight roles (admin/sysadmin/principal/vice_principal) may pass
  `?department=` to inspect a specific branch. Reuses the same loader as the
  admin ledger; no permission grants changed.
- **Student mentor visibility**: ✅ ADDED. `/api/student/mentor` returns only
  the authenticated student's own assignment and never serialises counseling
  note content (count only).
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

## Preserved security boundaries

- Faculty may not grade their own marks (maker-checker in marks/correct).
- Faculty may not grade assignments they don't own.
- Student can only see PUBLISHED marks (not DRAFT/LOCKED).
- Student can only submit their own assignment row.
- Bridge private-only categories never broadcast publicly.
- Attendance scope: class teacher OR active subject faculty assignment.

## Gaps requiring explicit approval

- **Publish marks**: `/api/exam/results/publish` is `controller_examinations` only. No UI page currently exists for this role. Adding a publish page requires explicit approval (changes authentication/RBAC policy surface).
- **Student materials page**: Reading study-materials already permits student role, but no UI surface exists. Adding UI is additive, no RBAC change needed.
# Faculty — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Academic mentors and instructors; class attendance entry, internal marks drafting/submission, student mentoring, study material, class analytics.
- **Responsibilities:** Run classes, mark attendance, enter internal marks (NOT result processing), mentor mentees, manage class sections.
- **Institutional Position:** Tier 2 academic role; reports to dean.
- **Scope of Authority:** Assigned classes / mentees (faculty_assignments, class_sections).

## 2. Access and Permissions
- **Authorized modules:** faculty_console, person_profile.
- **UI routes:** /faculty (attendance command-center, marks, schedule, mentees, materials, notifications).
- **Capabilities:**
  - Security: faculty.class.confirm, faculty.class.review, faculty.roll.call, faculty.mark.amend, faculty.swap.request.
  - UX: faculty.classes.view.
- **Denied:** result processing (addl_controller_results), other departments' data, publish results.

## 3. Navigation
- /faculty (main page), /faculty/academics, /faculty/periods/*, /faculty/schedule, /faculty/materials, /faculty/assignments, /faculty/evaluations, /faculty/marks, /faculty/mentees, /faculty/internal-exams, /faculty/live, etc.

## 4. Dashboard
- Class confirm/review/roll, mark amend, swap, student mentoring overview.

## 5. Page-by-Page Instructions
### /faculty
- Purpose: academic mentors/instructors dashboard.
### /faculty/class-assignments
- Assign classes to students.
### /faculty/marks
- Enter internal marks, amend, submit.

## 6. Operational Procedures
1. Login as faculty.
2. Attendance: take roll call → POST attendance API; prefill from last marks.
3. Mark entry: internal + external via marks APIs; late corrections go to addl_controller_academic.
4. Mentor mentees through mentee pages.

## 7. Notifications and Statuses
- Mark submission status, attendance lock/condonation audit trail.

## 8. Errors and Troubleshooting
- Late correction routing failure → addl_controller_academic.

## 9. Role Restrictions
- Cannot process results (addl_controller_results); cannot access other departments' data; cannot publish results.

## 10. Related Roles
- staff (handover management), hod (department head), dean (supervisor).

## 11. Verification Requirements
- Mark amendment flow, attendance daily aggregation.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/faculty.yaml`, `RBAC.md`, `20271230000016_attendance_daily_aggregate.sql`.

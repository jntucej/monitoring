# Hod — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Departmental head (HOD) for academic or administrative department; responsible for class attendance entry, internal mark draft and submission, student mentoring, study material, class analytics.
- **Responsibilities:** Run classes, mark attendance, enter internal marks (NOT result processing), mentor mentees, manage class sections.
- **Institutional Position:** Tier 2 operational role; reports to dean or dean's office.
- **Scope of Authority:** Departmental scope (assigned classes / mentees).

## 2. Access and Permissions
- **Authorized modules:** faculty_console, person_profile.
- **UI routes:** /faculty (attendance command-center, marks, schedule, mentees, materials, notifications).
- **Capabilities:**
  - Security: faculty.class.confirm, faculty.class.review, faculty.roll.call, faculty.mark.amend, faculty.swap.request.
  - UX: faculty.classes.view.
- **Denied:** result processing (addl_controller_results), other departments' data, publish results.

## 9. Actions
- **roll_call:** take attendance → POST attendance API; prefill from last marks (CHANGES.md).
- **enter_marks:** internal + external submission via marks APIs; late correction routes to addl_controller_academic.
- **class_confirm:** confirm class attendance → audit trail.

## 9. Notifications and Statuses
- Attendance status indicators, mark submission confirmations.

## 9. Role Restrictions
- Cannot process results (addl_controller_results).
- Cannot access other departments' data.
- Cannot publish results.

## 10. Related Roles
- faculty (reports to dean), hod (reports to dean), faculty_superintendent (reports to dean).

## 12. Technical Evidence
- `product-delivery-roles/01-roles/faculty.yaml`, `RBAC.md`, `20271230000016_attendance_daily_aggregate.sql`.
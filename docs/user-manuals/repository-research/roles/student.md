# Student — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Enrolled students at JNTUH CEJ; partitioned into day scholars and hostel residents. Manage gate movement passes, track attendance and academic milestones, view mess menus and tokens, submit campus complaints, respond to curfew/security notifications.
- **Responsibilities:** Gate passes, attendance tracking, marks/fees/mess viewing, complaints, curfew/SOS response.
- **Institutional Position:** Tier 1 primary constituent.
- **Scope of Authority:** Self (own records) + institutional (announcement/circular read).

## 2. Access and Permissions
- **Authorized modules:** student_console, person_profile.
- **UI routes:** 49 routes across 6 groups (docs/roles/student.md):
  - Dashboard/status: /student, /student/recap, /student/activity, /student/calendar, /student/id, /student/history, /student/qr.
  - Gate passes: /student/passes, /student/passes/[ticket], /student/permissions, /student/permissions/new, /student/pass-application, /student/gate-pass, /student/leave-requests.
  - Academics/attendance: /student/attendance, /student/attendance/dispute, /student/attendance/live, /student/academics, /student/materials, /student/assignments, /student/exams, /student/marks.
  - Hostel/mess: /student/hostel-mess, /student/mess/*, /student/mess/token, /student/mess/qr, /student/mess/special, /student/mess/reviews, /student/mess/hierarchy.
  - Community/complaints/SOS: /student/complaints, /student/complaints/new, /student/complaints/[id].
  - Notifications: /student/notifications.
- **Capabilities:**
  - Security: campus.entry, campus.exit, credential.view, day.out.request, hostel.leave.apply, overstay.view, mess.off.request.
  - UX: movement.view, classes.view, attendance.view, hostel.leave.view, curfew.view, hostel.occupancy.view, expected-return.view, return-gate.view, assignment.view, mess.view, marks.view, exams.view, fees.view, scholarships.view.
- **When conditions:** day.out.request → isDayScholar; hostel.leave.apply → hosteller + in-campus; curfew.view → hosteller.

## 3. Navigation
- Top-level: /student (dashboard) with sub-routes per groups above.
- DrillDownNav quick-jump links, EntityInspector contextual detail drawer.

## 4. Dashboard
- Purpose: Persona-aware landing. Day scholars: real-time attendance %, today's schedule (MyDayStrip), action items. Hostellers: curfew countdowns, ActivePassCard, resident status.

## 5. Page-by-Page Instructions
### /student
- Dashboard with role-aware KPI strip + campus pulse.
### /student/passes
- View active, historical, pending gate passes; approval chain status; QR pass display.
### /student/permissions/new
- Pass request workflow: select type (Late Arrival, Early Leave, Outpass, Medical Leave) → fill destination, reason, departure/expected return → submit → approval chain.
### /student/mess/token
- View mess tokens, QR presentation for gate scanning.

## 6. Operational Procedures
1. Login as student (OIDC mock or seed).
2. Request gate pass via /student/permissions/new.
3. Track approval chain in /student/passes.
4. At gate, present QR from /student/qr or /student/mess/qr.
5. Hostel leave: /student/leave-requests (hosteller + in-campus).

## 7. Notifications and Statuses
- Pass approval/rejection, curfew alerts, SOS notifications, fee due alerts.

## 8. Errors and Troubleshooting
- Day scholar cannot apply for hostel leave (when condition).
- Pass approval chain stuck → escalate via complaints.

## 9. Role Restrictions
- Own records only (RLS). Cannot view other students' data.

## 10. Related Roles
- parent, guardian (family scope), operator (gate scanning), hostel_manager (leave approval).

## 11. Verification Requirements
- Gate pass approval chain, attendance dispute flow, mess token QR.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/student.yaml`, `docs/roles/student.md`, `src/lib/roles.ts` (STUDENT='student'), `RBAC.md`.
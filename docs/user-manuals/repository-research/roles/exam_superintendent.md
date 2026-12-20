# Exam Superintendent (Chief Superintendent) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Operational exam-day role; the Principal acts as Chief Superintendent on exam day. Responsible for candidate attendance, hall access, spot exceptions, schedule management, reports.
- **Responsibilities:** Run exam day: candidate attendance tracking, hall access control, spot exceptions, schedule coordination, incident reporting, daily reports.
- **Institutional Position:** Tier 4 examination-branch (exam-day). Live exam-day console at /exam/superintendent/* (6 pages: home, schedule, hierarchy, incidents, reports).
- **Scope of Authority:** Examination branch (exam-day); candidate attendance + hall access.

## 2. Access and Permissions
- **Authorized modules:** exam_console.
- **UI routes:** /exam/superintendent/* (home, schedule, hierarchy, incidents, reports).
- **Capabilities:** exam-day console (candidate attendance, hall access, spot exceptions, schedule, incidents, reports) — API-enforced via docs/roles/exam_superintendent.md.
- **Denied:** mark entry / result processing (separation of duties).

## 3. Navigation
- /exam/superintendent/* dedicated console sub-routes.

## 4. Dashboard
- Candidate attendance live feed, hall access status, exception flags, schedule overview, incident log.

## 5. Page-by-Page Instructions
### /exam/superintendent/home
- Purpose: main exam-day cockpit.
### /exam/superintendent/schedule
- Purpose: exam-day schedule.
### /exam/superintendent/hierarchy
- Purpose: departmental hierarchy view.
### /exam/superintendent/incidents
- Purpose: spot exceptions.
### /exam/superintendent/reports
- Purpose: daily reports.

## 6. Operational Procedures
1. Login as exam_superintendent.
2. Use /exam/superintendent/* pages for candidate attendance, hall access, exceptions.
3. Monitor schedule and incidents in real time.
4. Report issues via /exam/superintendent/incidents.

## 7. Notifications and Statuses
- Attendance gaps, hall access denials, exception alerts, report generation.

## 8. Errors and Troubleshooting
- Hall access denied without proper credentials → check hall access rules.

## 9. Role Restrictions
- Cannot process marks or results (separation of duties).

## 10. Related Roles
- OIE (approval requests), addl_controller_results, principal (acts as chief superintendent).

## 11. Verification Requirements
- Live exam-day command drill, candidate attendance capture, hall access enforcement.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/exam_superintendent.yaml`, `src/app/exam/superintendent/*`, `docs/roles/exam_superintendent.md`.

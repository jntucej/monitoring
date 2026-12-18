# Staff — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Non-teaching institutional staff (office staff) — shift schedules, handover management, maintenance ticket tracking, exam support duties as assigned.
- **Responsibilities:** Log duty completion, manage shifts, submit leave/maintenance requests, track requests.
- **Institutional Position:** Tier 2 internal operator (admin staff).
- **Scope of Authority:** Own duties + staff requests; denied: academic marking (faculty), gate approval.

## 2. Access and Permissions
- **Authorized modules:** person_profile.
- **Capabilities:**
  - Security: staff.duties.log, staff.request.submit.
  - UX: staff.duties.view, staff.shift.view, staff.request.view, staff.mess.view, staff.incident.view.
- **UI routes:** /staff (shift/handover, maintenance, requests).

## 3. Navigation
- /staff/* (duty schedules, handover log, maintenance tickets, requests).

## 4. Dashboard
- Purpose: duty completion tracking, request status.

## 5. Page-by-Page Instructions
### /staff
- Purpose: staff console — duty logs, shifts, handover, requests.

## 6. Operational Procedures
1. Log duty completion (staff.duties.log).
2. Submit leave / maintenance request (staff.request.submit) → status REQUESTED→APPROVED/REJECTED/SUBSTITUTED/COMPLETED (faculty_leave_requests shape).

## 7. Notifications and Statuses
- Duty log confirmations, request status updates.

## 8. Errors and Troubleshooting
- N/A.

## 9. Role Restrictions
- Denied: academic marking (faculty), gate approval.

## 10. Related Roles
- faculty (department), worker (maintenance), caretaker (operations).

## 11. Verification Requirements
- Duty log, request submission flow.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/staff.yaml`, `RBAC.md`, `20271230000005` (staff_profiles table).
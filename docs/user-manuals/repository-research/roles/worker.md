# Worker — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Non-teaching institutional staff (maintenance, shift management, support).
- **Responsibilities:** Log duty completion, manage shifts, submit leave/maintenance requests, track requests.
- **Institutional Position:** Tier 2 internal operator (admin staff).
- **Scope of Authority:** Own duties + staff requests.

## 2. Access and Permissions
- **Authorized modules:** person_profile.
- **Capabilities:** staff.duties.log, staff.request.submit, staff.duties.view, staff.shift.view, staff.request.view, staff.mess.view, staff.incident.view.
- **Denied:** academic marking (faculty), gate approval.

## 4. Navigation
- /staff/* (duty schedules, handover log, maintenance tickets, requests).

## 6. Operational Procedures
1. Log duty completion (staff.duties.log).
2. Submit leave/maintenance request (staff.request.submit) → status REQUESTED→APPROVED/REJECTED/SUBSTITUTED/COMPLETED (faculty_leave_requests shape).

## 7. Notifications and Statuses
- Duty log confirmations, request status updates.

## 10. Role Restrictions
- Denied: academic marking (faculty), gate approval.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/staff.yaml`, `RBAC.md`, `20271230000005` (staff_profiles table).
# Mess In-Charge — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Mess In-Charge — responsible for mess (kitchen/restaurant) operations, waste management, supply ordering, and resident complaints related to mess.
- **Responsibilities:** Manage mess operations, handle resident complaints about food/mess, coordinate with kitchen staff, order supplies.
- **Institutional Position:** Tier 5 operational role; reports to hostel_manager.
- **Scope of Authority:** Institution-wide mess domain.

## 2. Access and Permissions
- **Authorized modules:** mess_incharge, person_profile.
- **UI routes:** /mess_incharge (mess console), /mess/* sub-routes.
- **Capabilities:** mess_off.request, mess.view, etc.
- **Denied:** academic marking, gate approval.

## 3. Navigation
- /mess_incharge (main mess console)

## 4. Dashboard
- Purpose: mess status, complaint queue, supply orders.

## 5. Page-by-Page Instructions
### /mess_incharge
- Purpose: mess in-charge console.
- Actions: view complaints, request food items, manage waste.

## 6. Operational Procedures
1. Login as mess_incharge.
2. View assigned mess blocks and resident complaints.
3. Submit complaint via /mess_incharge/complaints.
4. Request food items via /mess_incharge/food-requests.
5. Coordinate with kitchen staff.

## 7. Notifications and Statuses
- Complaint resolution, food request status.

## 8. Role Restrictions
- Cannot process academic matters or result processing.

## 9. Related Roles
- caretaker (housekeeping inspection), worker (maintenance), supervisor (supervises mess).

## 10. Verification Requirements
- Complaint handling flow, food request workflow.

## 11. Technical Evidence
- `product-delivery-roles/01-roles/mess_incharge.yaml`, `RBAC.md`.

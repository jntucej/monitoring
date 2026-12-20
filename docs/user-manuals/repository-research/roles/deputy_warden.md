# Deputy Warden — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Deputy Warden — assists Hostel Manager with day-to-day hostel operations, resident management, and leave approval processing.
- **Responsibilities:** Manage hostel blocks, review leave applications, coordinate with caretaker on maintenance, handle resident escalations.
- **Institutional Position:** Tier 5 operational role; reports to hostel_manager; may act as quorum partner for principal on hostel matters.
- **Scope of Authority:** Institution-wide hostel domain.

## 2. Access and Permissions
- **Authorized modules:** hostel_console, person_profile, caretaker.
- **UI routes:** /deputy_warden (shared deputy warden console), /hostel/* sub-routes.
- **Capabilities:** hostel_leave_approve, hostel_occupancy_view, hostel_leave_apply.
- **Denied:** academic marking, result processing.

## 3. Navigation
- /deputy_warden (deputy warden console)
- /hostel/* (hostel block management)

## 3. Page-by-Page Instructions
### /deputy_warden
- Purpose: deputy warden management console.
- Actions: review leave requests, view occupancy, coordinate with caretaker.

## 4. Operational Procedures
1. Login as deputy_warden.
2. Review leave applications via /deputy_warden/leave-requests.
3. Approve/reject leave requests.
4. View hostel occupancy via /deputy_warden/occupancy.
5. Coordinate with caretaker on block maintenance.

## 5. Notifications and Statuses
- Leave request status, occupancy changes.

## 6. Role Restrictions
- Cannot process academic matters (faculty domain).
- Cannot override principal on institutional matters.

## 7. Related Roles
- hostel_manager (supervisor), caretaker (maintenance), principal (quorum partner).

## 8. Verification Requirements
- Leave request approval flow, occupancy management, caretaker coordination.

## 9. Technical Evidence
- `product-delivery-roles/01-roles/deputy_warden.yaml`, `RBAC.md`.

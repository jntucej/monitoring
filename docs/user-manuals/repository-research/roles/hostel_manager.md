# Hostel Manager (Hostel Manager) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Hostel Manager — oversees hostel operations, resident welfare, leave management, occupancy, and hostel-related policies.
- **Responsibilities:** Manage hostel blocks, handle resident complaints, approve leave requests, manage occupancy, coordinate with caretaker and deputy_warden.
- **Institutional Position:** Tier 5 operational role; reports to dean or dean's office.
- **Scope of Authority:** Institution-wide hostel domain.

## 2. Access and Permissions
- **Authorized modules:** hostel_console, person_profile, caretaker.
- **UI routes:** /hostel_manager (hostel console), /hostel/* sub-routes, /deputy_warden (shared).
- **Capabilities:** hostel_manage, hostel_leave_apply, hostel_occupancy_view, hostel_leave_approve, hostel_occupancy_view, hostel_leave_apply, hostel_leave_approve.
- **Denied:** academic marking, result processing.

## 3. Navigation
- /hostel_manager (main hostel console)
- /hostel/* (hostel block management)
- /deputy_warden (shared deputy warden access)

## 3. Page-by-Page Instructions
### /hostel_manager
- Purpose: hostel management console.
- Actions: manage hostel blocks, approve leave requests, view occupancy, resolve complaints.

## 4. Operational Procedures
1. Login as hostel_manager.
2. Review hostel blocks and resident status.
3. Approve/reject leave requests via /hostel_manager/leave-requests.
4. Approve occupancy changes via /hostel_manager/occupancy.
5. Resolve resident complaints via /hostel_manager/complaints.

## 5. Notifications and Statuses
- Leave request status, occupancy changes, resident complaints.

## 6. Role Restrictions
- Cannot process academic matters (faculty domain).
- Cannot override deputy_warden decisions without quorum.

## 7. Related Roles
- deputy_warden, caretaker, dean (quorum partner), principal (quorum partner).

## 8. Verification Requirements
- Leave request approval flow, occupancy management, resident complaint resolution.

## 9. Technical Evidence
- `product-delivery-roles/01-roles/hostel_manager.yaml`, `RBAC.md`, `20270204000062_add_tenants_domain_settings.sql`, `20261125000001_warden_principal_consolidation.sql`.
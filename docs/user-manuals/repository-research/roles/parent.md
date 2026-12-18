# Parent — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Parent — family liaison; manages parent accounts, student data view permissions, communication with school/college, and hostel resident access for parents.
- **Responsibilities:** Family-scope view of student data (guardian_id), manage hostel resident access for parents, communication with school.
- **Institutional Position:** Tier 1 persona role; reports to parent.
- **Scope of Authority:** Hostel resident access for parents.

## 2. Access and Permissions
- **Authorized modules:** person_profile.
- **UI routes:** /parent/*, /guardian/*, /visitor/*, /person_profile.
- **Capabilities:** parent.request.submit, guardian.contact.otp, visitor scope.
- **When conditions:** day.out.request → isDayScholar; hostel.leave.apply → hosteller + in-campus; curfew.view → hosteller.

## 3. Navigation
- /parent (parent page)
- /guardian (guardian page)
- /visitor (visitor page)

## 4. Dashboard
- Purpose: parent interface status, links.

## 5. Page-by-Page Instructions
### /parent
- Purpose: parent dashboard.
### /guardian
- Purpose: guardian portal.
### /visitor
- Purpose: visitor check-in.

## 6. Operational Procedures
1. Login as parent.
2. View personal records, submit requests, communicate with school/college.
3. Grant/reserve hostel resident access for parents.

## 7. Notifications and Statuses
- Request submission status, access grants.

## 8. Errors and Troubleshooting
- Missing OIDC mapping → use planned MOCK/PROTOTYPE.

## 9. Role Restrictions
- Cannot process academic matters or result processing.

## 10. Related Roles
- parent, guardian, visitor, staff, worker, caretaker, deputy_warden.

## 11. Verification Requirements
- Hostel resident access grant, request submission, OTP delivery.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/parent.yaml`, `RBAC.md`.
# Guardian / Parent — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Guardian/Parent — family liaison; manages guardian/personal accounts, parent-child data, hostel resident access for guardians, and communication with parents.
- **Responsibilities:** Family-scope view of student data (guardian_id), manage hostel resident access for guardians, handle parent communications, OIDC group mapping PLANNED.
- **Institutional Position:** Tier 1 persona role; reports to parent/guardian.
- **Scope of Authority:** Hostel resident access for guardians.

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
- Purpose: family interface status, guardianship links.

## 5. Page-by-Page Instructions
### /parent
- Purpose: parent dashboard.
### /guardian
- Purpose: guardian portal.
### /visitor
- Purpose: visitor check-in.

## 6. Operational Procedures
1. Login as guardian or parent via SSO (planned).
2. View personal records, contact OTPs, submit requests.
3. Grant/reserve hostel resident access for guardians.

## 7. Notifications and Statuses
- Guardianship link status, request submissions.

## 8. Errors and Troubleshooting
- Missing OIDC mapping → use planned MOCK/PROTOTYPE.

## 9. Role Restrictions
- Cannot process academic matters or result processing.

## 10. Related Roles
- parent, guardian, visitor, staff, worker, caretaker, deputy_warden.

## 11. Verification Requirements
- Guardianship link creation, OTP delivery, resident access grant.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/guardian.yaml`, `RBAC.md`.

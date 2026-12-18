# Visitor — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Visitor — temporary guest; check-in, campus entry/exit, visit scope (own visit), and notifications.
- **Responsibilities:** Campus entry/exit for visitors, own pass only, visit-scope management.
- **Institutional Position:** Tier 1 persona role; reports to parent/guardian.
- **Scope of Authority:** Visit-only (own pass).

## 2. Access and Permissions
- **Authorized modules:** person_profile.
- **UI routes:** /visitor/* (check-in pages).
- **Capabilities:** visitor.check-in, visitor.schedule.
- **When conditions:** day.out.request → isDayScholar.

## 3. Navigation
- /visitor (main visitor page)

## 4. Dashboard
- Purpose: visitor status, entry/exit logs.

## 5. Page-by-Page Instructions
### /visitor
- Purpose: visitor check-in and exit.

## 6. Operational Procedures
1. Login as visitor via SSO (planned).
2. Check in at gate using QR or biometric.
3. Record visit duration, notify parents/guardians.

## 7. Notifications and Statuses
- Entry/exit timestamps, notification sent.

## 8. Errors and Troubleshooting
- Missing OIDC mapping → use planned MOCK/PROTOTYPE.

## 9. Role Restrictions
- Cannot access student data beyond own visit; no mark processing.

## 10. Related Roles
- guardian, parent, staff, worker, caretaker, deputy_warden.

## 11. Verification Requirements
- Check-in flow, exit logging.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/visitor.yaml`, `RBAC.md`.

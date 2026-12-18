# Chief Warden — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Chief Warden is not a separate user account; it is a ROLE CONTEXT applied to the Principal when acting on hostel matters (JNTUH doc Tier3 control 5).
- **Responsibilities:** When in `chief_warden` context, principal actions on hostel-related items are audited separately (role_context='chief_warden'). Oversees hostel leave chains, hostel operations, Mess Committee constitution.
- **Institutional Position:** Tier 5 context on principal. Does not create separate login.
- **Scope of Authority:** Hostel matters within principal's institutional-wide scope, subject to quorum rules.

## 2. Access and Permissions
- **Assignable?** NO — not assignable as independent user role. Only accessible via principal with role_context set.
- **CONFIG_ROLES_REGISTRY:** May exist as inactive/alias row.
- **DB CHECK:** `users.role='chief_warden'` may exist but no login path maps to it.

## 3. Navigation
- Same pages as principal (/principal, /sysadmin shared subset), but hostel audit rows logged with role_context='chief_warden'.

## 4. Dashboard
- Principal dashboard surfaces hostel context when activated.

## 5. Page-by-Page Instructions
- When acting as Chief Warden: perform principal hostel actions (leave approval, Mess Committee), audit trail records role_context='chief_warden'.

## 6. Operational Procedures
1. Principal logs in with principal role.
2. Select hostel context → role_context='chief_warden' set in session/audit.
3. Execute hostel operations (leave chain approval / Mess Committee).
4. Audit logs capture role_context separately from general principal actions.

## 7. Notifications and Statuses
- Hostel leave chain status, Mess Committee approvals, audit row flags.

## 8. Errors and Troubleshooting
- Context activation path NOT yet traced to server-authorized revocable flow (UNVERIFIED — DECISIONS-REQUIRED #3).

## 9. Role Restrictions
- Cannot be assigned to a separate user; must use principal account with context.
- Two-person quorum applies for high-risk hostel actions.

## 10. Related Roles
- Principal (parent role), hostel_manager, deputy_warden (operate under this context).

## 11. Verification Requirements
- role_context='chief_warden' logging, hostel leave chain under context.

## 12. Technical Evidence
- `product-delivery-roles/01-roles/principal.yaml` (db_role role_context), `docs/user-manuals/ROLE-LIFECYCLE-AND-ALIAS-MAP.md`, migration `20261125000001_warden_principal_consolidation.sql`, `20270114000001_new_roles_and_two_person_status.sql`.

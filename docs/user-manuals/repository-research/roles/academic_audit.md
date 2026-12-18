# Academic Audit (T0 Committee) — User Manual Research Draft

## 1. Role Overview
- **Purpose:** Statutory / advisory governance body (Academic Audit); wired for grant/revoke + governance quorum; no dedicated console.
- **Responsibilities:** Governance decisions referenced by governance_matrix + escalation ladders; academic audit oversight.
- **Institutional Position:** Tier 0 statutory / advisory committee. PARTIAL status: registered, grantable via POST /api/admin/users/[id]/roles.
- **Scope of Authority:** Institution-wide governance (advisory).

## 2. Access and Permissions
- **Authorized modules:** admin console (role management), governance_matrix.
- **UI routes:** None dedicated (`console: NONE`); members act via admin role management + governance_matrix.
- **Capabilities:** none listed; governance_matrix governs quorum + escalation.
- **Denied:** none explicitly.

## 3. Navigation
- /admin/governance (governance surface).
- POST /api/admin/users/[id]/roles — ALL_ROLES includes 'academic_audit'.

## 4. Operational Procedures
1. Login as admin.
2. Access governance_matrix surfaces via /admin/.
3. Grant/revoke academic_audit role via POST /api/admin/users/[id]/roles.
4. Review academic audit governance decisions per governance_matrix.

## 5. Notifications and Statuses
- Role grant/revoke events, governance decisions.

## 6. Role Restrictions
- No dedicated console; role management via admin + governance_matrix only.

## 7. Related Roles
- council, anti_ragging_committee, board_of_studies, curricular_advisory, iqac, senate, timetable_committee.

## 8. Verification Requirements
- Governance_matrix quorum enforcement, role grant/revoke logs.

## 9. Technical Evidence
- `product-delivery-roles/01-roles/academic_audit.yaml`, `src/app/api/admin/users/[id]/roles/route.ts`, migration `20271207000001`, `20280102000001_role_registry_final_end_state.sql`.
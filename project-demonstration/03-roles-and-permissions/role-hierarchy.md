# Role Hierarchy

## 19 Roles (from RBAC.md / src/config/roles/*.ts)

| Role | Purpose | Level |
|------|---------|-------|
| admin | Institution administration | High |
| sysadmin | System diagnostics & infrastructure | High (technical) |
| principal | Top escalation authority; Chief Warden/Superintendent | Highest |
| vice_principal | Escalated anomalies, hostel + security rollups | High |
| hod | Department head; faculty + student oversight | Medium |
| supervisor | Gate/shift operations, guard coverage | Operational |
| operator | Gate entry/exit, terminal check-ins | Operational |
| faculty | Teaching staff; class attendance | Medium |
| staff | Admin/office/lab staff | Medium |
| worker | Estate/housekeeping/contract workers | Operational |
| student | Students; classes, attendance, leave | Low |
| guardian | Parent/guardian; child status | Low |
| visitor | Campus visitors | Low |
| plus: hostel wardens, exam roles, etc. | See RBAC.md | |

## Key Architectural Decisions (verified)

- **Warden merged into Principal:** Warden responsibilities sit under Principal-level structure (/warden redirects to /principal).
- **Principal is top escalation:** includes Chief Warden/Superintendent duties; quorum-gated actions.
- **Faculty KPI restricted:** faculty see only their own relevant data.
- **Sysadmin diagnostic:** infrastructure visibility, not business authority.
- **Role hierarchy vs. config ownership:** separate concerns — RBAC defines who can see; catalog defines thresholds/policies.

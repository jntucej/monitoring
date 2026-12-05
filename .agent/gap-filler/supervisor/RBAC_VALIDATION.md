# RBAC Validation — Supervisor

- SupervisorShell allows roles: supervisor, principal, admin, sysadmin.
- All /api/supervisor/* endpoints enforce supervisor-or-above via role check.
- Backend authorization authoritative; UI gating only for UX.
- No changes to RBAC made in this pass.

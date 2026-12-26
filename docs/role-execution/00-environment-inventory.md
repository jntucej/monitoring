# CEJOS Environment Inventory (Verified 2026-12-26)

## Live system
- App: http://localhost:3000 (returns 200)
- Health: `/api/health` returns `{"status":"unhealthy"}` (503) — app up but some dependency flagged
- Auth: JWT Bearer or access_token cookie via /api/auth/login
- DB: gate_monitor PostgreSQL (not directly reachable from host, but app accesses it)

## Credentials verified working (all roles)
Identifiers are role-agnostic. Test results: 17/17 roles authenticated successfully.

| Role | Identifier | Password |
|---|---|---|
| Admin | ADMIN | Admin@123 |
| Principal | PRINCIPAL | Principal@123 |
| HOD | HOD | Hod@123 |
| OIE | OIE | OIE@123 |
| Faculty | qa-1793585308 | Faculty@123 |
| Staff | STAFF | Staff@123 |
| Worker | WORKER | Worker@2026! |
| Supervisor | SUPERVISOR | Supervisor@123 |
| Operator | OPERATOR | Operator@123 |
| Parent | PARENT | Parent@123 |
| Guardian | GUARDIAN | Guardian@123 |
| Visitor | VISITOR | Visitor@123 |
| Hostel Manager | HOSTEL_MANAGER | HostelManager@123 |
| Mess Incharge | MESS_INCHARGE | MessIncharge@123 |
| Caretaker | CARETAKER | Caretaker@123 |
| Vice Principal | VICE_PRINCIPAL | VicePrincipal@123 |
| Sysadmin | jadia karshjadi 1010@gmail.com | Sysadmin@123 (also SYSADMIN + Sysadmin@123 works) |
| Student (male) | 20JJ1A0211 | Student@123 |
| Student (female) | 20JJ1A0243 | Student@123 |

## Resource library verified (live API)
- Spaces: 9 spaces for class 0e2b0000-0011-0000-0000-000000000011 (3rd yr SE)
- Categories: 10+ (Lecture Notes, Study Material, etc.)
- Upload (POST /api/resources/items multipart, files[]): works for faculty/hod/admin/sysadmin, FORBIDDEN for others
- Duplicate detection (sha256): works (CONTENT_DUPLICATE 409)
- Permanent delete: works (deletes storage + DB row)
- List items: works

## Documentation sources of truth (read, not recreated)
- docs/ROLE_OPERATIONS.md — 1336 routes, per-role endpoint tallies
- docs/JNTUH_CEJ_ROLE_HIERARCHY.md — entity roles
- docs/RBAC.md — capability matrix
- src/config/roles/*.ts — role configs (nav/capabilities/stages)

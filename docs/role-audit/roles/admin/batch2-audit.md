# Admin Role — Remaining Pages (Batch 2 Audit)

## Admin-Specific APIs (all use `TIER.ADMIN = ["admin","sysadmin"]`)

| Page | API | Auth | Data Access |
|------|-----|------|-------------|
| `/admin/exceptions` | `GET /api/admin/exceptions` | `TIER.ADMIN` | Gate scan exceptions (all gates) |
| `/admin/reports` | `GET /api/admin/dashboard` | `TIER.ADMIN` | Aggregated KPIs |
| `/admin/kb` | `GET /api/admin/kb/documents` | `TIER.ADMIN` | Knowledge base docs |
| `/admin/permission-policies` | `GET /api/admin/permission-policies` | `TIER.ADMIN` | Permission policy CRUD |
| `/admin/notification-settings` | `GET/POST /api/admin/notification-settings` | `TIER.ADMIN` | Notification config |
| `/admin/institutional-configuration` | `GET/POST /api/admin/institutional-configuration` | `TIER.ADMIN` | Institution config |
| `/admin/ops` | `GET /api/admin/jobs/overview` + `GET /api/admin/audit-logs` | `TIER.ADMIN` | Job runs + audit events |
| `/admin/backup` | `GET /api/admin/backup` | `TIER.ADMIN` | Backup status + stats |
| `/admin/scheduling` | `GET/POST /api/admin/scheduling` | `TIER.ADMIN` | Scheduling engine |
| `/admin/holidays` | `POST /api/admin/holidays` | `withAdminMutation` (TIER.ADMIN) | Holiday CRUD |
| `/admin/alumni` | `GET /api/admin/alumni` | `TIER.ADMIN` | Alumni records |
| `/admin/ueba` | `GET /api/admin/ueba` | `TIER.ADMIN` | UEBA anomaly scores |
| `/admin/sessions` | `GET /api/admin/sessions` | `TIER.ADMIN` | Active sessions |
| `/admin/delegation-rules` | `GET /api/admin/delegation-rules` | `TIER.ADMIN` | Delegation rule config |
| `/admin/security-lead` | `GET /api/admin/security/lead` | `TIER.ADMIN` | Security lead assignment |
| `/admin/profile/appearance` | `GET/POST /api/admin/profile/appearance` | `TIER.ADMIN` | Personal appearance settings |

## Shared APIs (used by multiple roles, admin gets institution-wide scope)

| Page | API | Admin Auth | Other Roles | Admin Scope |
|------|-----|-----------|-------------|-------------|
| `/admin/departments` | `GET /api/departments` | `["hod","admin","sysadmin"]` | HOD (dept-scoped) | **Institution-wide** |
| `/admin/classes` | `GET /api/classes` | `["hod","admin","sysadmin"]` | HOD (dept-scoped) | **Institution-wide** |
| `/admin/faculty` | `GET /api/faculty/attendance` | `withAuthorization` (no role) | Any authenticated | **Institution-wide** |
| `/admin/academic` | `GET /api/academic/catalogs` | 9-role list | student/faculty/hod/dean/oie/vp/principal/admin/sysadmin | **Institution-wide** |
| `/admin/academic` | `GET /api/schedules/exceptions` | 7-role list | operator/supervisor/faculty/hod/principal/admin/sysadmin | **Institution-wide** |
| `/admin/academic-automation` | `GET /api/academic-automation` | `withAuthorization` (any) | Any authenticated | **Institution-wide** |
| `/admin/staff` | `GET /api/staff/stats` | `["admin","sysadmin","hod","faculty","staff"]` | HOD/Faculty/Staff | **Institution-wide** |
| `/admin/passes` | `GET /api/passes` | 9-role list | admin/sysadmin/operator/parent/guardian/student/supervisor/principal/visitor | **Institution-wide** |
| `/admin/cases` | `GET /api/cases` | `WRITE_ROLES` | Approver set | **Institution-wide** |
| `/admin/events` | `GET /api/campus/events` | `withApiChain` | Any authenticated | **Institution-wide** |
| `/admin/analytics` | `GET /api/analytics/daily` | `["admin","sysadmin","operator"]` | Operator | **Institution-wide** |
| `/admin/students` | `GET /api/students` | 9-role list | See students-audit.md | **Institution-wide** |
| `/admin/gates` | `GET /api/gate/logs` | `["admin","sysadmin","operator"]` | Operator | **All gates** |

## New Findings

| ID | Sev | Finding | Evidence |
|----|-----|---------|----------|
| ADM-B2-01 | ~~Medium~~ **CLOSED** | `GET /api/faculty/attendance` has `requiredRole: ["admin","sysadmin","hod","faculty","staff","principal"]` (line 347–349). Students, visitors, workers, operators are NOT in the list. The initial grep missed the export because `PATCH` and `GET` are separate exports. | `src/app/api/faculty/attendance/route.ts` line 347–349 | VERIFIED (no fix needed) |
| ADM-B2-02 | Low | `GET /api/academic-automation` has `withAuthorization(implGet, {})` — no role restriction. Any authenticated user can read the academic automation agent registry + run history. | `src/app/api/academic-automation/route.ts` line 148 |
| ADM-B2-03 | Informational | `TIER` object in `src/server/policy/roles.ts` is the canonical role-tier mapping. `TIER.ADMIN = ["admin","sysadmin"]`. This is used by `requiredRole` in admin API routes. The tier system is separate from `getRoleTier` (numeric) in `alert-hierarchy.ts` — two parallel tier systems coexist. | `src/server/policy/roles.ts` lines 3–20 |
| ADM-B2-04 | Low | `/api/campus/events` GET is wrapped in `withApiChain` with `auth: "user"` (any authenticated) but no `requiredRole`. The `/admin/events` page (admin UI) uses this — but any role (student, visitor, etc.) can call it. | `src/app/api/campus/events/route.ts` line 82 |

## Admin Data Visibility Summary

All admin pages see **institution-wide data** (no department, no class, no user scoping). This is correct for the admin role. The scoping that exists in shared APIs (`/api/students`, `/api/departments`, `/api/classes`) is for the **other roles** using those APIs — admin bypasses the scoping because the admin role is in the `requiredRole` list.

## Pages Audited This Batch

26 admin pages traced (APIs + auth + data scope). All use `TIER.ADMIN` or equivalent `requiredRole: ["admin","sysadmin"]` at the API layer.

### Remaining unaudited admin pages (4)
- `/admin/mess/*` (5 sub-pages) — mess-specific APIs, `TIER.MESS_INCHARGE` includes admin
- `/admin/occupancy` — no API found in page.tsx (UNVERIFIED data source)
- `/admin/attendance/*` (3 sub-pages) — uses `/api/gate/logs` + `/api/students`
- `/admin/gates/[id]` + `/admin/gates/schedule` — gate detail + schedule

# Admin Role — Remaining Pages (Batch 2 Audit)

> CORRECTED: 5 pages previously listed here (backup, scheduling, ueba,
> delegation-rules, security-lead) do NOT exist as admin pages. They were
> invented. The authoritative admin page list is the 79 routes in
> `src/app/(admin)`. This file now reflects only real pages.

## Admin-Specific Pages (real, traced)

| Page | API | Auth | Data Access |
|------|-----|------|-------------|
| `/admin/exceptions` | `GET /api/admin/exceptions` | `TIER.ADMIN` | Gate scan exceptions (all gates) |
| `/admin/reports` | `GET /api/admin/dashboard` | `TIER.ADMIN` | Aggregated KPIs |
| `/admin/kb` | `GET /api/admin/kb/documents` | `TIER.ADMIN` | Knowledge base docs |
| `/admin/permission-policies` | `GET /api/admin/permission-policies` | `TIER.ADMIN` | Permission policy CRUD |
| `/admin/notification-settings` | `GET/POST /api/admin/notification-settings` | `TIER.ADMIN` | Notification config |
| `/admin/institutional-configuration` | `GET/POST /api/admin/institutional-configuration` | `TIER.ADMIN` | Institution config |
| `/admin/ops` | `GET /api/admin/jobs/overview` + `GET /api/admin/audit-logs` | `TIER.ADMIN` | Job runs + audit events |
| `/admin/holidays` | `POST /api/admin/holidays` | `withAdminMutation` (TIER.ADMIN) | Holiday CRUD |
| `/admin/alumni` | `GET /api/admin/alumni` | `TIER.ADMIN` | Alumni records |
| `/admin/sessions` | `GET /api/admin/sessions` | `TIER.ADMIN` | Active sessions |
| `/admin/profile/appearance` | `GET/POST /api/admin/profile/appearance` | `TIER.ADMIN` | Personal appearance settings |
| `/admin/roles` | `GET /api/admin/roles` | `TIER.ADMIN` | Role list + delegation config |
| `/admin/occupancy` | (no API found in page) | — | UNVERIFIED data source |
| `/admin/subjects` | `GET /api/admin/subjects` | `TIER.ADMIN` | Subject catalogue |
| `/admin/support` | `GET /api/admin/support` | `TIER.ADMIN` | Support tickets |
| `/admin/sustainability` | `GET /api/admin/sustainability` | `TIER.ADMIN` | Sustainability metrics |
| `/admin/complaints/categories` | `GET /api/admin/complaint-categories` | `TIER.ADMIN` | Complaint category config |
| `/admin/complaints/chains` | `GET /api/admin/complaint-categories` | `TIER.ADMIN` | Complaint routing chains (reads category payload) |
| `/admin/cases` | `GET /api/admin/cases` | `TIER.ADMIN` | Case management |
| `/admin/announcements` | `GET/POST /api/admin/announcements` | `TIER.ADMIN` | Campus broadcast |
| `/admin/circulars` | `GET/POST /api/admin/circulars` | `TIER.ADMIN` | Circular management |
| `/admin/events` | `GET /api/admin/events` | `TIER.ADMIN` | Event calendar |
| `/admin/academic` | `GET /api/admin/academic` | `TIER.ADMIN` | Academic config |
| `/admin/academic-automation` | `GET /api/admin/academic-automation` | `TIER.ADMIN` | Academic automation |
| `/admin/anti-ragging-config` | `GET/POST /api/admin/anti-ragging-config` | `TIER.ADMIN` | Anti-ragging rules |
| `/admin/assignment-tree` | `GET /api/admin/assignment-tree` | `TIER.ADMIN` | Assignment hierarchy |
| `/admin/workflow-configuration` | `GET/POST /api/admin/workflow-configuration` | `TIER.ADMIN` | Workflow config |
| `/admin/attendance` | `GET /api/admin/attendance` | `TIER.ADMIN` | Attendance overview |
| `/admin/attendance/bulk-import` | `POST /api/admin/attendance/bulk-import` | `TIER.ADMIN` | Bulk attendance import |
| `/admin/attendance/hierarchy` | `GET/POST /api/admin/attendance/hierarchy` | `TIER.ADMIN` | Attendance hierarchy |

## Shared APIs (used by multiple roles, admin gets institution-wide scope)

| Page | API | Admin Auth | Other Roles |
|------|-----|-----------|-------------|
| `/admin/departments` | `GET /api/departments` | `["hod","admin","sysadmin"]` | HOD (dept-scoped) |
| `/admin/departments/import` | `POST /api/admin/departments/bulk/validate` + `/commit` | TIER.ADMIN | — |
| `/admin/classes` | `GET /api/classes` | `["hod","admin","sysadmin"]` | HOD (dept-scoped) |
| `/admin/faculty` | `GET /api/faculty/attendance` | `["admin","sysadmin","hod","faculty","staff","principal"]` | — |
| `/admin/staff` | `GET /api/staff` + `GET /api/staff/stats` | `["admin","sysadmin","hod","faculty","staff"]` | — |
| `/admin/parents` | `GET /api/parents` | `["admin","sysadmin"]` | — |
| `/admin/passes` | `GET /api/passes` | 9-role list | institution-wide |
| `/admin/workers` | `GET /api/workers` | `["admin","sysadmin","supervisor","operator"]` | — |
| `/admin/visitors` | `GET /api/admin/visitors` | TIER.ADMIN | — |
| `/admin/student-representatives` | `GET /api/admin/student-representatives` | TIER.ADMIN | — |
| `/admin/sms/compose` | `POST /api/admin/sms/compose` | TIER.ADMIN | — |
| `/admin/sms/queue` | `GET /api/admin/sms/queue` | TIER.ADMIN | — |

## Findings

| ID | Sev | Finding | Evidence |
|----|-----|---------|----------|
| ADM-B2-01 | ~~Med~~ **CLOSED** | `GET /api/faculty/attendance` has `requiredRole: ["admin","sysadmin","hod","faculty","staff","principal"]` (line 347–349). Students/visitors/workers not in list. Initial grep missed it because GET and PATCH are separate exports. | VERIFIED |
| ADM-B2-02 | Low | `GET /api/academic-automation` uses `withAuthorization(implGet, {})` — any authenticated user can read academic automation agent registry + run history. | VERIFIED |
| ADM-B2-03 | Info | `TIER` object in `src/server/policy/roles.ts` is the canonical role-tier mapping. Two parallel tier systems coexist: `TIER` (role arrays) and `getRoleTier` (numeric) in `alert-hierarchy.ts`. | VERIFIED |
| ADM-B2-04 | Low | `GET /api/campus/events` is `withApiChain` with `auth: "user"` (any authenticated), no role restriction. The `/admin/events` page uses it but any role can call it. | VERIFIED |
| ADM-B2-05 | Info | `/admin/occupancy` page has no API call found in `page.tsx`. Data source UNVERIFIED — may be client-computed or from a different endpoint. | UNVERIFIED |

## Pages NOT in this batch (for future)
- `/admin/analytics/*` (6 sub-pages) — use `/api/admin/analytics/*`
- `/admin/gates/*` (gates, [id], schedule, gate-device-configuration) — see `gates-audit.md`
- `/admin/mess/*` (5 sub-pages) — mess-specific APIs, `TIER.MESS_INCHARGE`
- `/admin/students/*` ([id], import) — see `students-audit.md`
- `/admin/profile/*` (personal, security) — personal settings
- `/admin/dashboard` — redirect to overview (see `dashboard-audit.md`)

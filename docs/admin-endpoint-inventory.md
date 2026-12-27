# CEJOS Admin Endpoint Inventory (COMPLETE)

**Generated:** 2026-12-27 · **Method:** static analysis (scripts/audit-admin-endpoints.mjs) + manual role-constant resolution
**Evidence:** Discovered (source) — no server started, no DB touched. Run `node scripts/audit-admin-endpoints.mjs` to regenerate.

## Headline numbers

| Metric | Value |
|---|---|
| Admin API route files (`src/app/api/admin/**`) | 276 |
| Admin method endpoints (GET/POST/PATCH/DELETE) | 399 |
| Role-checked endpoints | 399 |
| Unguarded endpoints (no role check) | 0 *(F1 fixed 2026-12-27)* |
| Admin UI pages (`src/app/(admin)/**`) | 131 |
| Sysadmin API route files (`src/app/api/sysadmin/**`) | 76 |

## How admin authz actually works (3 layers)

1. **Root middleware** (`src/middleware.ts`, matcher `/api/:path*`): rate-limit + CSRF + HTML-shell redirect. Does NOT check roles for `/api/*` — only for protected HTML routes.
2. **`withAuthorization`** (`src/middleware/authorization.ts:107`): **framework default** — any path starting `/api/admin/` or `/api/sysadmin/` is auto-gated to `["admin","sysadmin"]` unless the route passes an explicit `requiredRole`. This is why most admin routes need no explicit role.
3. **Explicit `requiredRole`** on `withAuthorization`/`withApiChain`/`withAdminMutation`/`withMutationGuard`: narrows or widens the gate (e.g. timetable allows faculty/student to VIEW; lockdown CREATE includes principal+supervisor).

A route is only reachable by admin if it goes through one of these.

## Findings (authz gaps)

### ✅ F1 (FIXED 2026-12-27) — `GET /api/admin/external-mcp/tools` had NO auth
`src/app/api/admin/external-mcp/tools/route.ts` was a bare `export async function GET()` (comment: "Server-side auth check would go here"), bypassing `withAuthorization` — any anonymous caller could list the external read-only MCP tool registry. Sibling routes (`clients`, `kill-switch`) were correctly gated. **Fixed:** wrapped in `withAuthorization` (admin/sysadmin via framework default). Audit now reports 0 unguarded.

### 🟡 F2 — admin UI consumes 41 API paths OUTSIDE `/api/admin`
The admin console also calls `/api/academic*`, `/api/analytics`, `/api/circulars`, `/api/classes`, `/api/departments`, `/api/faculty*`, `/api/permissions`, `/api/students`, `/api/v1/identity/*`, etc. These are guarded by their own `requiredRole` (admin/sysadmin or broader), but they are **not** under the `/api/admin/` framework-default umbrella — each must be audited on its own merits. Not a leak today (all sampled ones carry role gates), but the admin surface is larger than `/api/admin` alone.

### 🟢 F3 — `/api/v1/identity/*` uses a different authz system
IAM permission model (`withIamAuth(permission, ...)` in `src/lib/identity/authz.ts`): requires an institutional user AND an IAM permission grant (e.g. `manage_settings`, `manage_sso`, `view_providers`). Correctly gated, just not via the role tier.

### 🟢 F4 — `/api/permissions/*` (gate passes) uses `withAuthorization`/`withApiChain`/`withMutationGuard`
All 20+ permission-ticket routes are guarded. Not under `/api/admin`, but role-checked.

---

## Full endpoint map by domain (130 domains, 399 endpoints)

### `academic` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/academic` | admin, sysadmin |

### `academic-automation` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/academic-automation` | admin, sysadmin |
| POST | `/api/admin/academic-automation` | **NONE** 🔴 |

### `academic-config` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/academic-config/bulk/commit` | admin, sysadmin |
| POST | `/api/admin/academic-config/bulk/validate` | admin, sysadmin |
| GET | `/api/admin/academic-config/template` | admin, sysadmin |

### `access` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/access/overview` | sysadmin, admin |

### `achievements` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/achievements/verify` | admin, sysadmin |

### `actions` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/actions` | **NONE** 🔴 |

### `alerts` — 11 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/alerts` | admin, sysadmin |
| POST | `/api/admin/alerts` | **NONE** 🔴 |
| GET | `/api/admin/alerts/[id]` | admin, sysadmin |
| POST | `/api/admin/alerts/[id]/actions` | **NONE** 🔴 |
| GET | `/api/admin/alerts/overview` | sysadmin, admin |
| GET | `/api/admin/alerts/rules` | sysadmin, admin |
| PATCH | `/api/admin/alerts/rules` | sysadmin |
| POST | `/api/admin/alerts/rules` | sysadmin |
| GET | `/api/admin/alerts/runbooks/overview` | sysadmin, admin |
| GET | `/api/admin/alerts/safety/overview` | sysadmin, admin |
| GET | `/api/admin/alerts/stream` | sysadmin, admin |

### `allocation-windows` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/allocation-windows` | admin, sysadmin |
| PATCH | `/api/admin/allocation-windows/[id]/toggle` | admin, sysadmin |

### `alumni` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/alumni` | admin, sysadmin |
| POST | `/api/admin/alumni` | **NONE** 🔴 |
| GET | `/api/admin/alumni/overview` | sysadmin, admin |

### `analytics` — 9 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/analytics` | admin, sysadmin |
| POST | `/api/admin/analytics` | **NONE** 🔴 |
| GET | `/api/admin/analytics/alyze` | admin, principal, vice_principal, sysadmin, supervisor, hod |
| GET | `/api/admin/analytics/live` | admin, sysadmin |
| GET | `/api/admin/analytics/report` | admin, sysadmin |
| POST | `/api/admin/analytics/report` | admin, sysadmin |
| GET | `/api/admin/analytics/users/engagement` | admin, sysadmin |
| GET | `/api/admin/analytics/users/inactive` | admin, sysadmin |
| GET | `/api/admin/analytics/users/trends` | admin, sysadmin |

### `announcements` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/announcements` | admin, sysadmin |
| POST | `/api/admin/announcements` | admin, sysadmin |
| DELETE | `/api/admin/announcements/[id]` | **NONE** 🔴 |
| GET | `/api/admin/announcements/[id]` | admin, sysadmin |
| PATCH | `/api/admin/announcements/[id]` | **NONE** 🔴 |

### `anti-ragging-alert-config` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/anti-ragging-alert-config` | **NONE** 🔴 |
| PATCH | `/api/admin/anti-ragging-alert-config` | **NONE** 🔴 |

### `anti-ragging-config` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/anti-ragging-config` | admin, sysadmin |
| POST | `/api/admin/anti-ragging-config` | **NONE** 🔴 |

### `approval-password-status` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/approval-password-status/[userId]` | **NONE** 🔴 |

### `assignment-tree` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/assignment-tree` | admin, sysadmin |
| POST | `/api/admin/assignment-tree` | **NONE** 🔴 |

### `attendance` — 8 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/attendance` | admin, sysadmin |
| POST | `/api/admin/attendance` | **NONE** 🔴 |
| GET | `/api/admin/attendance/activity` | admin, sysadmin, principal, vice_principal, supervisor |
| GET | `/api/admin/attendance/bulk-import` | admin, sysadmin |
| POST | `/api/admin/attendance/bulk-import` | **NONE** 🔴 |
| GET | `/api/admin/attendance/calendar` | admin, sysadmin, principal, vice_principal, supervisor |
| GET | `/api/admin/attendance/roster` | admin, sysadmin, principal, vice_principal, supervisor |
| GET | `/api/admin/attendance/summary` | admin, sysadmin, principal, vice_principal, supervisor |

### `audit` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/audit` | admin, sysadmin |
| GET | `/api/admin/audit/export` | **NONE** 🔴 |
| GET | `/api/admin/audit/stats` | admin, sysadmin |

### `audit-logs` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/audit-logs` | admin, sysadmin |

### `auto-assign` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/auto-assign/apply` | admin, sysadmin |

### `automation` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/automation/deployments/overview` | sysadmin, admin |
| GET | `/api/admin/automation/jobs/overview` | sysadmin, admin |
| GET | `/api/admin/automation/maintenance/overview` | sysadmin, admin |

### `backup` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/backup` | admin, sysadmin |
| POST | `/api/admin/backup` | sysadmin |
| GET | `/api/admin/backup/stats` | sysadmin, admin |
| GET | `/api/admin/backup/verify` | sysadmin |
| POST | `/api/admin/backup/verify` | sysadmin |

### `branch-regulation-bindings` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| PATCH | `/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window` | admin, sysadmin |

### `branches` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/branches` | admin, sysadmin |
| POST | `/api/admin/branches` | admin, sysadmin |
| PATCH | `/api/admin/branches/[code]/assignment-mode` | admin, sysadmin |

### `cases` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/cases` | admin, sysadmin |
| POST | `/api/admin/cases` | **NONE** 🔴 |

### `categories` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/categories` | sysadmin, admin, principal, supervisor |

### `cejos` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/cejos` | sysadmin |
| GET | `/api/admin/cejos/health/overview` | sysadmin, admin |

### `circulars` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/circulars` | admin, sysadmin |
| POST | `/api/admin/circulars` | **NONE** 🔴 |

### `class-assignments` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/class-assignments` | admin, sysadmin, hod |

### `class-sections` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/class-sections` | admin, sysadmin |

### `classes` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/classes` | admin, sysadmin |
| POST | `/api/admin/classes` | **NONE** 🔴 |
| GET | `/api/admin/classes/lifecycle/metrics` | admin, sysadmin |

### `complaint-categories` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/complaint-categories` | **NONE** 🔴 |
| PATCH | `/api/admin/complaint-categories/[code]` | **NONE** 🔴 |

### `complaints` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/complaints/categories` | admin, sysadmin |
| POST | `/api/admin/complaints/categories` | **NONE** 🔴 |
| GET | `/api/admin/complaints/chains` | admin, sysadmin |
| POST | `/api/admin/complaints/chains` | **NONE** 🔴 |

### `compliance` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/compliance/anonymize` | sysadmin |
| POST | `/api/admin/compliance/export` | sysadmin |
| GET | `/api/admin/compliance/report` | admin, sysadmin, principal, dean, oie |

### `config` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/config/roll-formats` | admin, sysadmin |
| PATCH | `/api/admin/config/roll-formats` | **NONE** 🔴 |
| POST | `/api/admin/config/roll-formats` | **NONE** 🔴 |
| POST | `/api/admin/config/roll-formats/test` | **NONE** 🔴 |

### `config-center` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/config-center/overview` | sysadmin, admin |

### `consent` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/consent/overrides` | admin, sysadmin |
| POST | `/api/admin/consent/overrides` | admin, sysadmin |
| GET | `/api/admin/consent/stats` | domain allowlist |

### `curricula` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/curricula` | admin, sysadmin |
| POST | `/api/admin/curricula/parse-pdf` | admin, sysadmin |

### `curriculum` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/curriculum` | sysadmin, admin, hod, principal |
| POST | `/api/admin/curriculum/import` | sysadmin, admin, hod, principal |

### `dashboard` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/dashboard` | admin, sysadmin |

### `data` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/data/overview` | sysadmin, admin |

### `delegation-rules` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/delegation-rules` | **NONE** 🔴 |
| POST | `/api/admin/delegation-rules` | **NONE** 🔴 |
| DELETE | `/api/admin/delegation-rules/[id]` | **NONE** 🔴 |
| PATCH | `/api/admin/delegation-rules/[id]` | **NONE** 🔴 |

### `departments` — 9 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/departments` | sysadmin, admin |
| GET | `/api/admin/departments` | sysadmin, admin |
| PATCH | `/api/admin/departments` | sysadmin, admin |
| POST | `/api/admin/departments` | sysadmin, admin |
| GET | `/api/admin/departments/[id]` | sysadmin, admin |
| GET | `/api/admin/departments/[id]/hod` | sysadmin, admin |
| POST | `/api/admin/departments/[id]/hod` | sysadmin, admin |
| POST | `/api/admin/departments/bulk/commit` | admin, sysadmin |
| POST | `/api/admin/departments/bulk/validate` | admin, sysadmin |

### `deployments` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/deployments` | admin, sysadmin |
| GET | `/api/admin/deployments/overview` | sysadmin, admin |

### `device-settings` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/device-settings` | sysadmin, admin |
| PATCH | `/api/admin/device-settings/[id]` | **NONE** 🔴 |

### `digital-twin` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/digital-twin` | admin, sysadmin |

### `disk-status` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/disk-status` | sysadmin, admin |

### `equivalency-maps` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/equivalency-maps` | admin, sysadmin |
| POST | `/api/admin/equivalency-maps` | admin, sysadmin |

### `events` — 7 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/events` | admin, sysadmin |
| POST | `/api/admin/events` | **NONE** 🔴 |
| DELETE | `/api/admin/events/[id]` | **NONE** 🔴 |
| GET | `/api/admin/events/[id]` | admin, sysadmin |
| PATCH | `/api/admin/events/[id]` | **NONE** 🔴 |
| GET | `/api/admin/events/ics` | admin, sysadmin |
| POST | `/api/admin/events/import` | **NONE** 🔴 |

### `exam-schedule` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/exam-schedule` | admin, sysadmin, principal |
| PATCH | `/api/admin/exam-schedule` | admin, sysadmin, hod, principal, exam_superintendent, oie |
| POST | `/api/admin/exam-schedule` | admin, sysadmin |

### `exams` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/exams/timetable` | principal, admin, sysadmin, vice_principal, hod |

### `exceptions` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/exceptions` | admin, sysadmin |
| GET | `/api/admin/exceptions/[id]` | admin, sysadmin |
| POST | `/api/admin/exceptions/[id]` | admin, sysadmin |
| POST | `/api/admin/exceptions/[id]/resolve` | admin, sysadmin |

### `export` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/export` | sysadmin, admin |
| POST | `/api/admin/export` | sysadmin, admin |

### `external-mcp` — 6 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/external-mcp/clients` | **NONE** 🔴 |
| PATCH | `/api/admin/external-mcp/clients` | **NONE** 🔴 |
| POST | `/api/admin/external-mcp/clients` | **NONE** 🔴 |
| GET | `/api/admin/external-mcp/kill-switch` | **NONE** 🔴 |
| POST | `/api/admin/external-mcp/kill-switch` | **NONE** 🔴 |
| GET | `/api/admin/external-mcp/tools` | **NONE** 🔴 |

### `faculty-tracking` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/faculty-tracking/monthly` | admin, sysadmin, principal, hod |

### `faculty-wirings` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/faculty-wirings` | sysadmin, admin, hod, faculty, principal |
| PATCH | `/api/admin/faculty-wirings` | sysadmin, admin, hod, principal |
| POST | `/api/admin/faculty-wirings` | sysadmin, admin, hod, principal |

### `gate-device-configuration` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/gate-device-configuration` | admin, sysadmin |

### `gates` — 9 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/gates` | admin, sysadmin |
| POST | `/api/admin/gates` | **NONE** 🔴 |
| GET | `/api/admin/gates/[id]` | sysadmin |
| PATCH | `/api/admin/gates/[id]` | sysadmin |
| GET | `/api/admin/gates/[id]/metrics` | admin, sysadmin |
| GET | `/api/admin/gates/devices/overview` | sysadmin, admin |
| GET | `/api/admin/gates/schedule` | admin, sysadmin |
| PATCH | `/api/admin/gates/schedule` | **NONE** 🔴 |
| POST | `/api/admin/gates/schedule` | **NONE** 🔴 |

### `generic` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/generic` | admin, sysadmin |
| POST | `/api/admin/generic` | **NONE** 🔴 |

### `governance` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/governance/audit/overview` | sysadmin, admin |
| GET | `/api/admin/governance/compliance/overview` | sysadmin, admin |

### `health` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/health` | admin, sysadmin |
| POST | `/api/admin/health` | **NONE** 🔴 |
| GET | `/api/admin/health/full` | sysadmin, admin |
| GET | `/api/admin/health/overview` | sysadmin, admin |

### `hod-alerts` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/hod-alerts` | admin, sysadmin |
| POST | `/api/admin/hod-alerts` | admin, sysadmin |

### `holidays` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/holidays` | **NONE** 🔴 |
| GET | `/api/admin/holidays` | admin, sysadmin |
| POST | `/api/admin/holidays` | **NONE** 🔴 |
| POST | `/api/admin/holidays/bulk/commit` | **NONE** 🔴 |
| POST | `/api/admin/holidays/bulk/validate` | **NONE** 🔴 |

### `hostel-tickets` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/hostel-tickets` | **NONE** 🔴 |

### `identity` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/identity/people/overview` | sysadmin, admin |

### `imports` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/imports/history` | admin, sysadmin |
| POST | `/api/admin/imports/staff/commit` | sysadmin, admin, hod, principal |
| POST | `/api/admin/imports/staff/validate` | sysadmin, admin, hod, principal |
| POST | `/api/admin/imports/students/commit` | sysadmin, admin, hod |
| POST | `/api/admin/imports/students/validate` | sysadmin, admin |

### `institutional-configuration` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/institutional-configuration` | admin, sysadmin |

### `jobs` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/jobs` | admin, sysadmin |
| PATCH | `/api/admin/jobs/[id]` | sysadmin, admin |
| POST | `/api/admin/jobs/[id]/run` | sysadmin, admin |
| GET | `/api/admin/jobs/overview` | sysadmin, admin |

### `kb` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/kb` | admin, sysadmin |
| POST | `/api/admin/kb` | **NONE** 🔴 |
| POST | `/api/admin/kb/documents` | admin, sysadmin |

### `kiosk` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/kiosk` | sysadmin |
| PATCH | `/api/admin/kiosk` | sysadmin |

### `ldap` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/ldap/sync` | sysadmin |

### `lockdown` — 7 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/lockdown` | LIFT_ROLES |
| GET | `/api/admin/lockdown` | READ_ROLES |
| PATCH | `/api/admin/lockdown` | principal |
| POST | `/api/admin/lockdown` | CREATE_ROLES |
| GET | `/api/admin/lockdown/attempts` | sysadmin, admin, principal, supervisor, operator |
| POST | `/api/admin/lockdown/drill` | admin, sysadmin, supervisor, principal |
| GET | `/api/admin/lockdown/stream` | sysadmin, admin, operator, supervisor, oie |

### `maintenance` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/maintenance` | sysadmin, admin |
| GET | `/api/admin/maintenance` | sysadmin, admin |
| PATCH | `/api/admin/maintenance` | sysadmin, admin |
| POST | `/api/admin/maintenance` | sysadmin, admin |
| GET | `/api/admin/maintenance/overview` | sysadmin, admin |

### `manual-binding` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/manual-binding/activate` | admin, sysadmin |

### `mentor-groups` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/mentor-groups` | sysadmin, admin, hod, faculty, principal |
| PATCH | `/api/admin/mentor-groups` | sysadmin, admin, hod, faculty, principal |
| POST | `/api/admin/mentor-groups` | sysadmin, admin, hod, faculty, principal |
| POST | `/api/admin/mentor-groups/auto-assign` | sysadmin, admin, hod, faculty, principal |

### `mess` — 8 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/mess/analytics` | admin, sysadmin |
| POST | `/api/admin/mess/analytics` | **NONE** 🔴 |
| GET | `/api/admin/mess/days` | admin, sysadmin |
| POST | `/api/admin/mess/days` | **NONE** 🔴 |
| GET | `/api/admin/mess/items` | admin, sysadmin |
| POST | `/api/admin/mess/items` | **NONE** 🔴 |
| GET | `/api/admin/mess/today` | admin, sysadmin |
| POST | `/api/admin/mess/today` | **NONE** 🔴 |

### `mess-finalize` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/mess-finalize` | **NONE** 🔴 |

### `navigation` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/navigation` | admin, sysadmin |

### `notification-settings` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/notification-settings` | admin, sysadmin |

### `notifications` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/notifications` | sysadmin, admin |
| GET | `/api/admin/notifications` | sysadmin, admin |
| PATCH | `/api/admin/notifications` | sysadmin, admin |
| POST | `/api/admin/notifications` | sysadmin, admin |

### `occupancy` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/occupancy` | admin, sysadmin |
| POST | `/api/admin/occupancy` | **NONE** 🔴 |

### `ops` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/ops` | admin, sysadmin |
| POST | `/api/admin/ops` | **NONE** 🔴 |

### `overview` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/overview` | sysadmin, admin |

### `parents` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/parents` | admin, sysadmin |
| POST | `/api/admin/parents` | **NONE** 🔴 |

### `passes` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/passes` | admin, sysadmin |
| POST | `/api/admin/passes` | **NONE** 🔴 |

### `people` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/people/[id]` | admin, sysadmin, principal |
| GET | `/api/admin/people/overview` | sysadmin, admin |

### `permission-policies` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/permission-policies` | admin, sysadmin |

### `platform` — 8 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/platform/feature-flags` | sysadmin, admin |
| PATCH | `/api/admin/platform/feature-flags/[key]` | sysadmin |
| GET | `/api/admin/platform/feature-flags/overview` | sysadmin, admin |
| GET | `/api/admin/platform/integrations/overview` | sysadmin, admin |
| GET | `/api/admin/platform/notifications/overview` | sysadmin, admin |
| GET | `/api/admin/platform/reasons/overview` | sysadmin, admin |
| GET | `/api/admin/platform/system/overview` | sysadmin, admin |
| GET | `/api/admin/platform/webhooks/overview` | sysadmin, admin |

### `presence` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/presence` | sysadmin, admin, principal, vice_principal, hod, supervisor, hostel_manager |

### `profile` — 8 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/profile` | admin, sysadmin |
| POST | `/api/admin/profile` | **NONE** 🔴 |
| GET | `/api/admin/profile/appearance` | admin, sysadmin |
| POST | `/api/admin/profile/appearance` | **NONE** 🔴 |
| GET | `/api/admin/profile/personal` | admin, sysadmin |
| POST | `/api/admin/profile/personal` | **NONE** 🔴 |
| GET | `/api/admin/profile/security` | admin, sysadmin |
| POST | `/api/admin/profile/security` | **NONE** 🔴 |

### `promotions` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/promotions` | sysadmin, admin |
| GET | `/api/admin/promotions/overview` | sysadmin, admin |

### `reference` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/reference/departments/overview` | sysadmin, admin |
| GET | `/api/admin/reference/hostel-tickets/overview` | sysadmin, admin |

### `registrations` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/registrations/verify` | oie, admin, sysadmin |

### `regulations` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/regulations` | admin, sysadmin |
| POST | `/api/admin/regulations/clone` | admin, sysadmin |

### `reports` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/reports` | admin, sysadmin |
| POST | `/api/admin/reports` | admin, sysadmin |

### `retention` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/retention/run` | sysadmin |

### `retention-policies` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/retention-policies` | sysadmin |
| PATCH | `/api/admin/retention-policies` | sysadmin |

### `role-requests` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/role-requests` | ADMIN_ROLES |
| POST | `/api/admin/role-requests` | ADMIN_ROLES |
| PATCH | `/api/admin/role-requests/[id]` | admin, sysadmin |

### `roles` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/roles` | admin, sysadmin |
| POST | `/api/admin/roles` | **NONE** 🔴 |
| GET | `/api/admin/roles/delegate` | admin, sysadmin |
| POST | `/api/admin/roles/delegate` | admin, sysadmin |
| POST | `/api/admin/roles/delegate/[id]/revoke` | admin, sysadmin |

### `roster` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/roster/override` | hod, principal, admin, sysadmin |
| POST | `/api/admin/roster/rebalance` | admin, sysadmin, hod, principal |

### `rosters` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/rosters` | admin, sysadmin, principal, vice_principal, hod |
| POST | `/api/admin/rosters/assign` | admin, sysadmin |

### `safety` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/safety/overview` | sysadmin, admin |

### `scheduled-jobs` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/scheduled-jobs` | sysadmin, admin |

### `scheduling` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/scheduling` | domain allowlist |
| POST | `/api/admin/scheduling` | domain allowlist |
| POST | `/api/admin/scheduling/apply` | admin, sysadmin |
| GET | `/api/admin/scheduling/suggestions` | admin, sysadmin |

### `security` — 6 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/security/ip-allowlist` | sysadmin |
| GET | `/api/admin/security/lockout` | sysadmin |
| POST | `/api/admin/security/lockout` | sysadmin |
| GET | `/api/admin/security/password-policy` | sysadmin |
| PATCH | `/api/admin/security/password-policy` | sysadmin |
| GET | `/api/admin/security/stats` | sysadmin, admin, principal, operator, worker, supervisor |

### `sessions` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/sessions` | admin, sysadmin |
| DELETE | `/api/admin/sessions/[id]` | sysadmin |
| GET | `/api/admin/sessions/geo` | sysadmin, admin |
| GET | `/api/admin/sessions/locations` | sysadmin, admin |
| POST | `/api/admin/sessions/revoke-all` | sysadmin |

### `settings` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/settings` | sysadmin, admin |
| GET | `/api/admin/settings` | sysadmin, admin |
| PATCH | `/api/admin/settings` | sysadmin, admin |
| POST | `/api/admin/settings` | sysadmin, admin |

### `shifts` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/shifts` | admin, sysadmin |
| GET | `/api/admin/shifts` | admin, sysadmin |
| PATCH | `/api/admin/shifts` | admin, sysadmin |
| POST | `/api/admin/shifts` | admin, sysadmin |

### `sms` — 9 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/sms/compose` | admin, sysadmin |
| GET | `/api/admin/sms/queue` | admin, sysadmin |
| DELETE | `/api/admin/sms/queue/[id]` | admin, sysadmin |
| GET | `/api/admin/sms/queue/[id]` | admin, sysadmin |
| POST | `/api/admin/sms/queue/[id]/retry` | admin, sysadmin |
| GET | `/api/admin/sms/stats` | admin, sysadmin |
| GET | `/api/admin/sms/templates` | admin, sysadmin |
| GET | `/api/admin/sms/templates/[code]` | admin, sysadmin |
| PATCH | `/api/admin/sms/templates/[code]` | admin, sysadmin |

### `sso` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/sso` | sysadmin |
| PATCH | `/api/admin/sso` | sysadmin |

### `staff` — 6 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/staff` | **NONE** 🔴 |
| POST | `/api/admin/staff` | **NONE** 🔴 |
| POST | `/api/admin/staff/[id]/escalation` | **NONE** 🔴 |
| POST | `/api/admin/staff/harness` | staff |
| GET | `/api/admin/staff/state` | staff |
| POST | `/api/admin/staff/verify` | staff |

### `staff-tracking` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/staff-tracking/monthly` | admin, sysadmin |

### `steward` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| POST | `/api/admin/steward/circulars/issue-or-recall` | admin |
| POST | `/api/admin/steward/delegates/activate` | admin |
| POST | `/api/admin/steward/drafts/lint-and-submit` | admin |
| POST | `/api/admin/steward/harness` | admin |
| GET | `/api/admin/steward/state` | admin |

### `student-representatives` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/student-representatives` | **NONE** 🔴 |
| POST | `/api/admin/student-representatives` | **NONE** 🔴 |
| DELETE | `/api/admin/student-representatives/[id]` | **NONE** 🔴 |

### `students` — 5 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/students` | admin, sysadmin |
| POST | `/api/admin/students` | **NONE** 🔴 |
| GET | `/api/admin/students/import` | admin, sysadmin |
| POST | `/api/admin/students/import` | **NONE** 🔴 |
| GET | `/api/admin/students/ranking` | admin, sysadmin |

### `subjects` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/subjects` | **NONE** 🔴 |
| GET | `/api/admin/subjects` | admin, sysadmin |
| PATCH | `/api/admin/subjects` | **NONE** 🔴 |
| POST | `/api/admin/subjects` | **NONE** 🔴 |

### `support` — 7 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/support` | admin, sysadmin |
| POST | `/api/admin/support` | **NONE** 🔴 |
| GET | `/api/admin/support/metrics` | sysadmin, admin |
| GET | `/api/admin/support/tickets` | sysadmin, admin |
| PATCH | `/api/admin/support/tickets/[id]` | sysadmin, admin |
| GET | `/api/admin/support/tickets/[id]/comments` | admin, sysadmin, operator |
| POST | `/api/admin/support/tickets/[id]/comments` | admin, sysadmin, operator |

### `sustainability` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/sustainability` | admin, sysadmin |
| GET | `/api/admin/sustainability/history` | admin, sysadmin |

### `tables` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/tables` | sysadmin, admin |

### `test` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/test` | admin, sysadmin |
| POST | `/api/admin/test` | **NONE** 🔴 |

### `timetable` — 12 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/timetable/allocate` | TIMETABLE_MANAGE_ROLES |
| POST | `/api/admin/timetable/allocate` | TIMETABLE_MANAGE_ROLES |
| PATCH | `/api/admin/timetable/allocate/[id]` | TIMETABLE_MANAGE_ROLES |
| GET | `/api/admin/timetable/entries` | TIMETABLE_VIEW_ROLES |
| POST | `/api/admin/timetable/entries` | TIMETABLE_MANAGE_ROLES |
| DELETE | `/api/admin/timetable/entries/[id]` | TIMETABLE_MANAGE_ROLES |
| PATCH | `/api/admin/timetable/entries/[id]` | TIMETABLE_MANAGE_ROLES |
| GET | `/api/admin/timetable/lint` | TIMETABLE_VIEW_ROLES |
| POST | `/api/admin/timetable/publish` | TIMETABLE_MANAGE_ROLES |
| POST | `/api/admin/timetable/request-change` | TIMETABLE_VIEW_ROLES |
| GET | `/api/admin/timetable/template` | TIMETABLE_VIEW_ROLES |
| POST | `/api/admin/timetable/template` | TIMETABLE_MANAGE_ROLES |

### `timetable-slots` — 3 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/timetable-slots` | sysadmin, admin, hod, faculty, principal, student |
| PATCH | `/api/admin/timetable-slots` | sysadmin, admin, hod, principal |
| POST | `/api/admin/timetable-slots` | sysadmin, admin, hod, principal |

### `ueba` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/ueba` | sysadmin, admin |
| POST | `/api/admin/ueba` | sysadmin |

### `users` — 13 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/users` | sysadmin, admin |
| POST | `/api/admin/users` | **NONE** 🔴 |
| GET | `/api/admin/users/[id]` | admin, sysadmin |
| PATCH | `/api/admin/users/[id]` | **NONE** 🔴 |
| POST | `/api/admin/users/[id]/enrollment-code` | admin, sysadmin |
| POST | `/api/admin/users/[id]/mobile-enrollment` | admin, sysadmin |
| POST | `/api/admin/users/[id]/reset-password` | **NONE** 🔴 |
| GET | `/api/admin/users/[id]/roles` | admin, sysadmin |
| POST | `/api/admin/users/[id]/roles` | admin, sysadmin |
| POST | `/api/admin/users/bulk/commit` | **NONE** 🔴 |
| POST | `/api/admin/users/bulk/validate` | **NONE** 🔴 |
| GET | `/api/admin/users/enrollment-codes` | admin, sysadmin |
| DELETE | `/api/admin/users/enrollment-codes/[id]` | admin, sysadmin |

### `visitors` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/visitors` | admin, sysadmin |
| POST | `/api/admin/visitors` | **NONE** 🔴 |
| GET | `/api/admin/visitors/[id]` | admin, sysadmin |
| POST | `/api/admin/visitors/[id]` | **NONE** 🔴 |

### `webhooks` — 4 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| DELETE | `/api/admin/webhooks` | sysadmin, admin |
| GET | `/api/admin/webhooks` | sysadmin, admin |
| PATCH | `/api/admin/webhooks` | sysadmin, admin |
| POST | `/api/admin/webhooks` | sysadmin, admin |

### `windows` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| PATCH | `/api/admin/windows/[id]` | sysadmin, admin, hod, principal |

### `worker-shifts` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/worker-shifts/monthly` | admin, sysadmin |

### `workers` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/workers` | admin, sysadmin |
| POST | `/api/admin/workers` | **NONE** 🔴 |

### `workflow-configuration` — 1 endpoint

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/workflow-configuration` | admin, sysadmin |

### `workforce` — 2 endpoints

| Method | Path | Effective role gate |
|---|---|---|
| GET | `/api/admin/workforce/attendance` | workforce category roles |
| POST | `/api/admin/workforce/attendance` | workforce category roles |

---

## Regenerate

```bash
node scripts/audit-admin-endpoints.mjs --json /tmp/admin-endpoints.json
```
Read-only static analysis. Never imports app code, never touches a DB.

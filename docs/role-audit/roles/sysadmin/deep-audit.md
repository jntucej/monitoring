# SYSADMIN ROLE — Deep Audit

## Role Identity (updated from role-overview.md)

| Field | Value |
|-------|-------|
| Role key | `"sysadmin"` |
| TIER | `TIER.SYSADMIN = ["sysadmin"]` (only role in this tier) |
| Privileged | ✅ `isPrivileged` + `isSuperAdmin` |
| Default landing | `/sysadmin` → `SentinelSysAdminDashboard` |
| Frontend guard | `AuthGuard allowedRoles={["sysadmin"]}` in `SysAdminShell` |
| Pages | 90 (all under `(sysadmin)/sysadmin/*`) |
| APIs | 57 under `/api/sysadmin/*` |

## Sysadmin-Only APIs (TIER.SYSADMIN = ["sysadmin"])

| API | Purpose |
|-----|---------|
| `GET /api/sysadmin/operations` | Live operations status |
| `GET /api/sysadmin/center` | Admin center aggregator |
| `GET /api/sysadmin/rls/drift` | RLS policy drift detection |
| `POST /api/sysadmin/quorum/cosign` | Two-person quorum co-signature (DB-verified sysadmin) |

## Shared APIs (TIER.ADMIN = ["admin","sysadmin"])

Most sysadmin monitoring/infrastructure APIs are shared with admin:

| API | Also accessible to |
|-----|-------------------|
| `/api/sysadmin/security-posture` | admin |
| `/api/sysadmin/infrastructure` | admin |
| `/api/sysadmin/deployments` | admin |
| `/api/sysadmin/recovery` | admin |
| `/api/sysadmin/backup-status` | admin |
| `/api/sysadmin/backup-maintenance-center` | admin |
| `/api/sysadmin/database-health` | admin |
| `/api/sysadmin/redis` | admin |
| `/api/sysadmin/autonomous-monitoring` | admin |
| `/api/sysadmin/logs` | admin |
| `/api/sysadmin/network` | admin |

**Finding SYS-DEEP-01 (INFORMATIONAL):** Admin has access to most sysadmin monitoring APIs. The sysadmin-exclusive surface is narrower than the 101-page UI suggests — it's primarily `operations`, `center`, `rls/drift`, and `quorum/cosign`.

## Quorum Co-Sign (VERIFIED)

`POST /api/sysadmin/quorum/cosign`:
- `requiredRole: "sysadmin"` (single role, not array)
- DB-verified: `if (auth.role !== "sysadmin") → 403`
- Writes to `policy_quorum_events` table
- Two-person rule: Principal drafts → Sysadmin co-signs

**Finding SYS-DEEP-02 (VERIFIED BY DESIGN):** The quorum system is a two-person control where principal drafts and sysadmin co-signs. Admin is NOT in the quorum path. This is correct.

## RLS Drift (Sysadmin-Only)

`GET /api/sysadmin/rls/drift`:
- `requiredRole: ["sysadmin"]` — NOT shared with admin
- Detects when Row-Level Security policies have drifted from the expected state
- This is a security-critical capability: if RLS policies are modified or removed, data isolation breaks

**Finding SYS-DEEP-03 (LOW):** Only sysadmin can check RLS drift. Admin cannot detect if RLS policies have been compromised. Given that admin has access to most other sysadmin APIs, this asymmetry may be intentional (RLS drift is a sysadmin-level concern) but it means admin is blind to a critical security state.

## Feature Flags

`/api/sysadmin/feature-flags` — NOT FOUND as a route. The sysadmin feature-flags page likely reads from a different source (possibly `analytics-flags.ts` or the config-center API). UNVERIFIED.

## Page-Level Data Access Summary

| Sysadmin Page | APIs Used | Data Scope |
|---------------|-----------|-----------|
| `/sysadmin/backup-maintenance` | 5 APIs (`backup-maintenance-center`, `backup-repo`, `recovery`, `storage-devices`, `usb-discovery`) | Infrastructure |
| `/sysadmin/system` | `database-health`, `redis`, `worker-jobs` | Infrastructure |
| `/sysadmin/exam-day` | `exam/access`, `exam/candidate-attendance` | Academic (institution-wide) |
| `/sysadmin/students` | `parents/link`, `students`, `users` | Institution-wide |
| `/sysadmin/gates` | `gates`, `users` | Institution-wide |
| `/sysadmin/classes` | `classes`, `departments` | Institution-wide |
| `/sysadmin/subjects` | `config/subjects`, `departments` | Institution-wide |
| `/sysadmin/navigation` | `config/navigation` | Config |
| `/sysadmin/consent` | `admin/consent/stats` | Compliance |
| `/sysadmin/alerts/rules` | `admin/alerts/rules` | Security |
| `/sysadmin/profile` | `admin/audit`, `admin/sessions`, `auth/change-password`, `profile` | Personal + admin |
| `/sysadmin/access` | `admin/sessions`, `roles-graph` | Access control |
| `/sysadmin/actions` | `sysadmin/automation-controls`, `sysadmin/forecasts` | Automation |
| `/sysadmin/achievements` | `campus/achievements` | Campus |
| `/sysadmin/communities` | `campus/communities` | Campus |
| `/sysadmin/hostel-tickets` | `admin/hostel-tickets` | Hostel |
| `/sysadmin/center` | `sysadmin/logs`, `sysadmin/network` | Infrastructure |
| `/sysadmin/app-map` | `dev/app-map` | Dev tooling |

## Checkpoint

- **Role:** Sysadmin
- **Pages deep-audited:** 20 (API + auth traced)
- **Pages inventoried:** 90
- **Key finding:** Sysadmin-exclusive API surface is narrow (4 endpoints); most monitoring is shared with admin
- **Security:** Quorum two-person rule verified; RLS drift sysadmin-only (SYS-DEEP-03)

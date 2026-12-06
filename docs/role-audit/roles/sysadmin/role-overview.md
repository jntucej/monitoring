# ROLE AUDIT: SYSADMIN

## 1. Role Identity

| Field | Value | Evidence |
|-------|-------|----------|
| Internal role key | `"sysadmin"` | `src/lib/roles.ts` line 9 |
| Privileged | `isPrivileged("sysadmin") → true` | `roles.ts` line 48 |
| Super-Admin | `isSuperAdmin("sysadmin") → true` | `roles.ts` line 51 |
| Default landing page | `/sysadmin` → `SentinelSysAdminDashboard` | `src/app/(sysadmin)/sysadmin/page.tsx` |
| Frontend guard | `AuthGuard allowedRoles={["sysadmin"]}` in `SysAdminShell` | `src/app/(sysadmin)/SysAdminShell.tsx` |
| API guard | All `/api/sysadmin/*` → `requiredRole: ["sysadmin"]` (some allow `["admin","sysadmin"]`) | `src/app/api/sysadmin/*/route.ts` |

## 2. Unique Sysadmin Capabilities (NOT available to Admin)

| Capability | API | Evidence |
|------------|-----|----------|
| View full audit trail (`scope=all`) | `GET /api/admin/audit-logs?scope=all` | DB-verified sysadmin-only check |
| Grant sysadmin role (with 2nd sysadmin approval) | `POST /api/admin/users/{id}/roles` | `ctx.auth.role !== "sysadmin"` → 403 |
| Lift campus lockdown (break-glass) | `DELETE /api/admin/lockdown` | `LIFT_ROLES: [principal, vice_principal, sysadmin]` |
| Infrastructure monitoring (57 API routes) | `/api/sysadmin/*` | — |
| RLS drift detection | `GET /api/sysadmin/rls/drift` | — |
| Database health | `GET /api/sysadmin/database-health` | — |
| Redis/worker monitoring | `GET /api/sysadmin/redis`, `/api/sysadmin/redis-worker` | — |
| Container monitoring | `GET /api/sysadmin/monitoring/containers` | — |
| Grafana embed | `GET /api/sysadmin/grafana/embed` | — |
| Deployment management | `GET/POST /api/sysadmin/deployments` | — |
| Autopilot / autonomous monitoring | `GET /api/sysadmin/autopilot`, `/api/sysadmin/autonomous-monitoring` | — |
| Quorum co-sign (two-person approval) | `POST /api/sysadmin/quorum/cosign` | — |
| Recovery operations | `POST /api/sysadmin/recovery` | — |
| Topology management | `GET/POST /api/sysadmin/topology` | — |
| USB device discovery | `GET /api/sysadmin/usb-discovery` | — |
| Security posture | `GET /api/sysadmin/security-posture` | — |
| Feature flags | `GET/POST /api/sysadmin/feature-flags` | — |
| Bot anomaly detection | `GET /api/sysadmin/bot/anomaly` | — |
| Agent traces | `GET /api/sysadmin/agent-traces` | — |
| Conduct policy console | `GET/POST /api/sysadmin/policy-console` | — |
| Drill re-arm (two-person) | `POST /api/sysadmin/drills/rearm` + `/approve` | — |

## 3. Page Inventory (90 routes)

### Groups by domain

| Domain | Pages |
|--------|-------|
| **Monitoring & Health** | `/sysadmin/health`, `/sysadmin/health/[tab]`, `/sysadmin/application-health`, `/sysadmin/database-health`, `/sysadmin/kernel-health`, `/sysadmin/monitoring/*`, `/sysadmin/infrastructure` |
| **Infrastructure** | `/sysadmin/docker-services`, `/sysadmin/devices`, `/sysadmin/storage-devices`, `/sysadmin/network`, `/sysadmin/integrations` |
| **Deployments & Jobs** | `/sysadmin/deployments`, `/sysadmin/jobs`, `/sysadmin/cron`, `/sysadmin/backup`, `/sysadmin/backup-maintenance` |
| **Security** | `/sysadmin/security` (if exists), `/sysadmin/security-posture` (API), `/sysadmin/rls/drift` (API) |
| **Automation** | `/sysadmin/autonomous`, `/sysadmin/autopilot`, `/sysadmin/agent-command-center` |
| **AI & Agent** | `/sysadmin/ai`, `/sysadmin/bot`, `/sysadmin/agent-traces` (API) |
| **Data & Compliance** | `/sysadmin/data`, `/sysadmin/compliance`, `/sysadmin/consent`, `/sysadmin/coc` |
| **Academic (read-only)** | `/sysadmin/academic-status`, `/sysadmin/attendance`, `/sysadmin/classes`, `/sysadmin/departments`, `/sysadmin/exam-day` |
| **Operations** | `/sysadmin/operations` (API), `/sysadmin/exit-reasons`, `/sysadmin/gate-schedule` |
| **Admin Center** | `/sysadmin/admin-center`, `/sysadmin/center`, `/sysadmin/manage` |
| **Approvals** | `/sysadmin/approvals` (two-person quorum) |
| **Modules** | `/sysadmin/modules` |
| **Feature Flags** | `/sysadmin/feature-flags` |
| **Alumni** | `/sysadmin/alumni`, `/sysadmin/alumni/auto`, `/sysadmin/alumni/deprovisioned`, `/sysadmin/alumni/graduated` |
| **Mess** | `/sysadmin/mess` (5 sub-pages) |
| **Events & Announcements** | `/sysadmin/events`, `/sysadmin/announcements` |
| **Campus** | `/sysadmin/campus-map`, `/sysadmin/app-map` |
| **Gates** | `/sysadmin/gates` |
| **Governance** | `/sysadmin/governance` |
| **Maintenance** | `/sysadmin/maintenance` |
| **Audit** | `/sysadmin/audit` |
| **Achievements** | `/sysadmin/achievements` |
| **Actions** | `/sysadmin/actions` |
| **Access** | `/sysadmin/access`, `/sysadmin/access-keys` |
| **Communities** | `/sysadmin/communities` |
| **Hostel** | `/sysadmin/hostel-tickets` |
| **Faculty** | `/sysadmin/faculty-assignments` |
| **Conduct** | `/sysadmin/conduct` |
| **Adapters** | `/sysadmin/adapters-and-runtime` |

## 4. Auth Model

### Frontend
- `SysAdminShell` wraps all `/sysadmin/*` pages with `AuthGuard allowedRoles={["sysadmin"]}`
- Non-sysadmin users are redirected (3-strike guard to prevent redirect loops)
- This is a **frontend-only** guard — the real security is at the API layer

### Backend
- All `/api/sysadmin/*` routes use `withAuthorization` or `withApiChain` with `requiredRole: ["sysadmin"]` (some allow `["admin","sysadmin"]`)
- 57 API routes confirmed

### Key Distinction: Sysadmin vs Admin
| Area | Admin | Sysadmin |
|------|-------|----------|
| User management | ✅ | ✅ |
| Gate operations | ✅ | ✅ |
| Alert triage | ✅ | ✅ |
| Audit logs (campus scope) | ✅ | ✅ |
| Audit logs (all scope) | ❌ | ✅ |
| Grant sysadmin role | ❌ | ✅ (with 2nd approval) |
| Lift lockdown | ❌ | ✅ (break-glass) |
| Infrastructure monitoring | ❌ | ✅ |
| Deployment management | ❌ | ✅ |
| RLS drift detection | ❌ | ✅ |
| Quorum co-sign | ❌ | ✅ |
| Recovery operations | ❌ | ✅ |
| Feature flags | ❌ | ✅ |

## 5. Security Findings

| ID | Sev | Finding | Status |
|----|-----|---------|--------|
| SYS-01 | Medium | `AuthGuard` is frontend-only. A non-sysadmin user can navigate to `/sysadmin/*` URLs and see the page shell render (loading state) before the API returns 403. No data leak, but poor UX + potential confusion. | VERIFIED |
| SYS-02 | Low | 57 sysadmin API routes — each individually audited? UNVERIFIED. The auth model is consistent (`requiredRole: ["sysadmin"]`) but individual handler logic (business rules, data scoping) is not traced for all 57. | UNVERIFIED |
| SYS-03 | Low | `/sysadmin/quorum/cosign` — two-person approval for high-impact actions. The second person must also be sysadmin. No independent role (e.g., principal) is in the quorum path. | VERIFIED (by design) |

## 6. Checkpoint

- **Role:** Sysadmin
- **Pages inventoried:** 90 (all listed above)
- **Pages deep-audited:** 0 (inventory only this session)
- **APIs inventoried:** 57
- **Unique capabilities identified:** 20 (listed in section 2)
- **Next:** Deep-audit `/sysadmin/health` + `/sysadmin/infrastructure` (highest risk pages)

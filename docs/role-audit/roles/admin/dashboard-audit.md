# PAGE AUDIT: Admin Dashboard (/admin/overview)

## Page Identity

| Field | Value | Evidence |
|-------|-------|----------|
| Route | `/admin/overview` | `src/app/(admin)/admin/overview/page.tsx` |
| Entry | `/admin` → 307 redirect to `/admin/overview` | `src/app/(admin)/admin/page.tsx` line 12 |
| Layout | `(admin)` → `AdminShell` (bare `<>{children}</>`, no sidebar) | `src/app/(admin)/layout.tsx`, `AdminShell.tsx` |
| Purpose | Live campus command centre: KPIs, alerts, gate status, telemetry, audit events | — |
| Auth | `GET /api/admin/overview` → `requiredRole: ["sysadmin", "admin"]` | `src/app/api/admin/overview/route.ts` line 364 |
| Rate limit | 120 req / 60 s window | same file, line 365 |

## UI Component Inventory

| # | Component | Data Source | API | Interactive? |
|---|-----------|-------------|-----|--------------|
| 1 | **KPI cards** (4) | `data.identity`, `data.gates.status`, `data.alerts`, `data.counts.access` | `GET /api/admin/overview` | No (display only) |
| 2 | **Alert banner** | `data.alerts` (open critical count) | same | Links to `/admin/alerts` |
| 3 | **Command health strip** | `data.command.health` (5 service states) | same | No |
| 4 | **Live Telemetry & Infographics** | `data.monitoring.errorRate24h`, `data.operations.traffic24h` | same | Links to `/admin/analytics`, `/admin/health` |
| 5 | **Alert severity chart** | `data.alerts.{critical,high,medium,low}` | same | No |
| 6 | **Gate fleet status (radial)** | `data.gates.status[]` | same | Links to `/admin/gates` |
| 7 | **Gender donut** | `GET /api/students/stats` → `byGender` | separate API, 60 s TTL | Links to `/admin/students` |
| 8 | **User status split (dual bar)** | `data.identity.{active,suspended,deprovisioned}` | same as #1 | No |
| 9 | **Recent audit events (list)** | `data.recentAuditEvents` (last 5) | same | Click → opens `EntityInspector` drawer |
| 10 | **Quick Actions** | `useAuthStore().user.role` | — (client-side) | 6 buttons → navigate |
| 11 | **Live Events Panel** | `useLiveEventStore` (fed by `LiveEventToaster` via SSE/polling) | — (client store) | Read-only list |
| 12 | **NotificationCenter** | `GET /api/notifications` (30 s poll) + `/api/alerts` + `/api/permissions` | 3 APIs | Read-only, 30 s poll |
| 13 | **TaskContinuity** | `GET /api/admin/actions` (resumed task state) | 1 API | Read-only |
| 14 | **UnifiedCampusCalendar** | `GET /api/admin/events` or similar | 1 API | Read-only |
| 15 | **DataFreshness badge** | `lastUpdated` timestamp (from poll) | — | No |
| 16 | **Refresh button** | triggers `load()` manually | — | Yes |

## API Calls Made by This Page

| API | Method | Auth | Used For |
|-----|--------|------|----------|
| `/api/admin/overview` | GET | `requiredRole: ["sysadmin","admin"]` | KPIs, alerts, gates, telemetry, audit events, counts |
| `/api/students/stats` | GET | `requiredRole: ["admin","sysadmin","hod","faculty","staff","supervisor"]` | Gender donut (institution-wide; HOD auto-scoped to dept) |
| `/api/notifications` | GET | role-based (served to specific roles) | NotificationCenter |
| `/api/alerts` | GET | role-based | NotificationCenter (derived bucket) |
| `/api/permissions` | GET | role-based | NotificationCenter (derived bucket) |
| `/api/admin/actions` | GET | admin-scoped | TaskContinuity (resumed task state) |

## QuickActions for Admin

From `src/components/admin/shared/QuickActions.tsx` — when `role === "admin"`:

| Button | Target Route |
|--------|-------------|
| Open Approval Inbox | `/admin/permission-policies` |
| View Escalated | `/admin/permission-policies` |
| New Request | `/admin/permission-policies` |
| All Pending | `/admin/permission-policies` |
| Scan Exceptions | `/admin/exceptions` |
| Dashboard | `/admin` (→ `/admin/overview`) |

## Data Visibility (Admin Scope)

| Data | Scope | Evidence |
|------|-------|----------|
| All users (by status) | Institution-wide | `users` table, no `department_id` filter in `/api/admin/overview` |
| Gate devices | Institution-wide | `gates.is_active`, no scope filter |
| Security alerts | All severities | `alerts` table, no role filter |
| Student demographics | Institution-wide | `/api/students/stats` — HOD auto-scoped, admin is not |
| Audit logs | Full history | `audit_logs` table |
| API error rates | Global | `api_metrics` table |
| Job runs (14d) | Global | `job_runs` table |
| Schema migrations | Global | `schema_migrations` |

## Navigation Map (from /admin/overview)

```mermaid
graph TD
    A[/admin/overview] -->|KPI: Users| B[/admin/users]
    A -->|KPI: Gates| C[/admin/gates]
    A -->|KPI: Alerts / Banner| D[/admin/alerts]
    A -->|KPI: Approvals| E[/admin/passes]
    A -->|Telemetry link| F[/admin/analytics]
    A -->|Error rate card| G[/admin/health]
    A -->|Gender donut| H[/admin/students]
    A -->|Quick Action: Inbox| I[/admin/permission-policies]
    A -->|Quick Action: Scan Exceptions| J[/admin/exceptions]
    A -->|Quick Action: Dashboard| A
```

## Backend Authorization

- `GET /api/admin/overview`: `withAuthorization({ requiredRole: ["sysadmin","admin"] })` — VERIFIED
- `GET /api/students/stats`: `withAuthorization({ requiredRole: ["admin","sysadmin","hod","faculty","staff","supervisor"] })` — VERIFIED
- HOD auto-scoping: when `callerRole === "hod"`, the handler resolves `department_id` from the caller's user row and forces `effectiveDeptFilter` — admin is NOT affected by this scoping (admin sees all) — VERIFIED

## Security Findings

| ID | Severity | Finding | Evidence | Status |
|----|----------|---------|----------|--------|
| D-01 | Low | `/api/students/stats` is accessible to `hod`, `faculty`, `staff`, `supervisor` — not just admin. The KPI card on the admin overview page is fine (admin is in the list), but the API itself is broader than admin-only. | `src/app/api/students/stats/route.ts` line 254 | VERIFIED |
| D-02 | Medium | `data.command.health` falls back to `["ok","ok","ok","ok","ok"]` if `checkSystemHealth()` throws. This means a failing health engine silently reports all-OK. The banner would not surface this. | `src/app/api/admin/overview/route.ts` lines 44–64 | VERIFIED |
| D-03 | Informational | MFA coverage is hardcoded to `0` — the MFA subsystem has been removed from the architecture, but the field is still in the response payload. | `route.ts` line 94–97 comment + `Promise.resolve([{ mfa_coverage: 0 }])` | VERIFIED |
| D-04 | Informational | `data.platform.envDrift` is hardcoded `0` — no live source yet. The comment says "reports 0 explicitly (not a fabricated constant)". | `route.ts` line 340 | VERIFIED |

## Error / Edge Cases

| Case | Behavior | Evidence |
|------|----------|----------|
| API 401/403 | `setError(json.error)` — banner shows "Failed to load overview"; offline mode activated | `page.tsx` lines 106–111 |
| Network error | `setIsOffline(true)` — offline banner shown, polling paused | `page.tsx` lines 109–111, 144–155 |
| Empty `data.gates.status` | `totalGates = 0` → "0/0" displayed, hint "All gates online" | `page.tsx` lines 158–160 |
| `statsData` fetch error | Gender donut shows "Demographics unavailable: {error}" + Retry button | `page.tsx` lines 566–576 |
| No alerts | Banner hidden (`openAlerts > 0` guard) | `page.tsx` line 319 |

## Responsive Behavior

- KPI grid: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` (fixed in prior commit)
- Telemetry charts: `grid-cols-1 md:grid-cols-2 xl:grid-cols-3`
- Demographics + audit: `grid-cols-1 lg:grid-cols-12` (5/7 split at lg)
- No sidebar on mobile (AdminShell is bare pass-through); navigation is via in-page links only
- **Known gap:** No `RoleResponsiveShell` for admin (unlike student/ops/visitor) — mobile navigation relies entirely on the QuickActions card + KPI card links

## Findings

| ID | Severity | Finding | Evidence | Impact |
|----|----------|---------|----------|--------|
| D-05 | Low | No global admin sidebar. Admin must navigate via KPI card links or QuickActions. On mobile this is the only way to reach sub-pages. | `AdminShell.tsx` is a bare fragment | Navigability gap on mobile |
| D-06 | Informational | `NotificationCenter` polls 3 separate endpoints (`/api/notifications`, `/api/alerts`, `/api/permissions`) every 30 s. For admin, `/api/notifications` may not serve admin (role-gated) — the component handles this with derived buckets. | `NotificationCenter.tsx` lines 60–70 comment | Minor perf: 3 parallel polls |
| D-07 | Low | `TaskContinuity` and `UnifiedCampusCalendar` are imported but their data sources (`/api/admin/actions`, `/api/admin/events`) are not confirmed to exist as routes. | `page.tsx` imports lines 33–34 | UNVERIFIED — check `find src/app/api/admin -name route.ts \| grep -E "actions\|events"` |

## Checkpoint

- **Page:** `/admin/overview`
- **UI:** ✅ Complete
- **Backend:** ✅ (6 APIs mapped)
- **RBAC:** ✅ (admin + sysadmin only)
- **Navigation:** ✅ (Mermaid map above)
- **Files inspected:** `admin/overview/page.tsx` (full), `api/admin/overview/route.ts` (full), `api/students/stats/route.ts`, `QuickActions.tsx`, `NotificationCenter.tsx`, `LiveEventsPanel.tsx`, `authContext.ts`, `authorization.ts`, `roles.ts`
- **Unresolved:** D-07 (TaskContinuity/UnifiedCampusCalendar data sources), does `/admin/students` route exist?
- **Next:** Admin → User Management (`/admin/users`)

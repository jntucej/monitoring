# Admin Navigation Map

## Entry Points

| Source | Destination | Method |
|--------|-------------|--------|
| `/admin` | `/admin/overview` | Server 307 redirect |
| Login (admin) | `/admin/overview` | `authStore` → `router.push` |
| QuickActions (any admin page) | `/admin/overview` | `router.push("/admin")` |
| Deep link | `/admin/{page}` | Direct URL |

## Complete Navigation Graph

```mermaid
graph TD
    subgraph Entry
        LOGIN[/login] -->|admin role| OV[/admin/overview]
        ADMIN_ROOT[/admin] -->|307| OV
    end

    subgraph "Dashboard (overview)"
        OV -->|KPI: Users| USERS[/admin/users]
        OV -->|KPI: Gates| GATES[/admin/gates]
        OV -->|KPI: Alerts| ALERTS[/admin/alerts]
        OV -->|KPI: Approvals| PASSES[/admin/passes]
        OV -->|Telemetry link| ANA[/admin/analytics]
        OV -->|Error rate card| HEALTH[/admin/health]
        OV -->|Gender donut| STUDENTS[/admin/students]
        OV -->|Quick Action: Inbox| PPOL[/admin/permission-policies]
        OV -->|Quick Action: Exceptions| EXC[/admin/exceptions]
    end

    subgraph "Identity"
        USERS -->|Dept card| DEPTS[/admin/departments]
        PPOL -->|Row action| DELEGS[/admin/delegation-rules]
        PPOL -->|Row action| ROLE_REQ[/admin/role-requests]
    end

    subgraph "Gates & Access"
        GATES -->|Row click| GATE_ID[/admin/gates/:id]
        GATES -->|Mode control| GATE_MODE["POST /api/operator/mode"]
        GATES -->|Schedule| GATE_SCHED[/admin/gates/schedule]
        GATES -->|Device config| GATE_DEV[/admin/gate-device-configuration]
        GATE_SCHED -->|Lockdown trigger| LOCKDOWN[/admin/lockdown]
    end

    subgraph "Security"
        ALERTS -->|Row click| ALERT_DETAIL[/admin/alerts/:id]
        HEALTH -->|DB panel| HEALTH_DB[/admin/health?tab=db]
        HEALTH -->|Redis panel| HEALTH_REDIS[/admin/health?tab=redis]
    end

    subgraph "Academic"
        ANA -->|Sub-tab| ANA_ADV[/admin/analytics/advanced]
        ANA -->|Sub-tab| ANA_OCC[/admin/analytics/occupancy]
        ANA -->|Sub-tab| ANA_PRED[/admin/analytics/predictive]
        ANA -->|Sub-tab| ANA_SUST[/admin/analytics/sustainability]
        ANA -->|Sub-tab| ANA_TRF[/admin/analytics/traffic]
        ANA -->|Sub-tab| ANA_USR[/admin/analytics/users]
        DEPTS -->|Row click| DEPT_ID[/admin/departments/:id]
        CLASSES[/admin/classes] -->|Row click| CLASS_ID[/admin/classes/:id]
        CLASS_ID -->|Tab| CLASS_TT[/admin/classes/:id/timetable]
    end

    subgraph "Student"
        STUDENTS -->|Row click| STUDENT_ID[/admin/students/:id]
        STUDENTS -->|Import| STUDENT_IMP[/admin/students/import]
        STUDENTS -->|Enrollment| STUDENT_ENR[/admin/students/enrollment]
        STUDENTS -->|Anti-ragging| STUDENT_AR[/admin/students/anti-ragging]
        STUDENT_AR -->|Config| AR_CFG[/admin/anti-ragging-config]
    end

    subgraph "Mess"
        MESS[/admin/mess] -->|Redirect| MESS_TODAY[/admin/mess/today]
        MESS -->|Tab| MESS_DAYS[/admin/mess/days]
        MESS -->|Tab| MESS_ITEMS[/admin/mess/items]
        MESS -->|Tab| MESS_ANA[/admin/mess/analytics]
    end

    subgraph "System"
        SETTINGS[/admin/settings]
        INST_CFG[/admin/institutional-configuration]
        BACKUP[/admin/backup]
        REPORTS[/admin/reports]
        AUDIT[/admin/audit-logs]
        SESSIONS[/admin/sessions]
        UEBA[/admin/ueba]
        SCHED[/admin/scheduling]
        COMPLIANCE[/admin/compliance]
        KB[/admin/kb]
        PROFILE_APP[/admin/profile/appearance]
    end

    subgraph "Security Config"
        SEC_STATS[/admin/security/stats]
        SEC_LOCKOUT[/admin/security/lockout]
        SEC_PW[/admin/security/password-policy]
        SEC_IP[/admin/security/ip-allowlist]
    end

    subgraph "Approvals & Passes"
        PASSES -->|Row| PASS_DETAIL[/admin/passes/:id]
        APPROVALS[/admin/approvals]
    end

    subgraph "Staff"
        STAFF[/admin/staff]
        STAFF_VERIFY[/admin/staff/verify]
    end
```

## Conditional Navigation

| Condition | Effect |
|-----------|--------|
| `data.alerts.critical > 0` | Red alert banner → `/admin/alerts` |
| `data.gates.status` has offline gates | Amber hint on "Gates Online" KPI |
| `role === "admin"` in QuickActions | 6 buttons (inbox, escalated, new request, all pending, scan exceptions, dashboard) |
| `role === "sysadmin"` in QuickActions | Same 6 buttons |
| `isOffline === true` | Offline banner; polling paused; Refresh button re-enables |
| `statsError` | Gender donut shows error + Retry button |

## Dead Ends

| Page | Issue |
|------|-------|
| `/admin/lockdown` | After lifting a lockdown, no navigation to "confirm lift" page — returns to same page with `active: null` |
| `/admin/profile/appearance` | No link back to main settings or profile overview |

## Redirects

| From | To | Type |
|------|-----|------|
| `/admin` | `/admin/overview` | Server 307 |
| `/admin/mess` | `/admin/mess/today` | Client redirect |

## Unauthorized Destinations (from admin context)

None found. All `/admin/*` routes are gated by `requiredRole: ["admin","sysadmin"]` at the API layer. The frontend has no client-side route guards (no `useAuthStore` role check in page components) — navigation relies entirely on the API returning 403 if the user somehow reaches the URL without the right role. The page would render with error states (API 403 → `setError`).

## Direct URL Accessibility

All `/admin/*` pages are directly accessible via URL. No client-side route guards exist. The `(admin)` layout is a bare fragment — no shell, no redirect-on-unauthorized. Protection is API-layer only.

**Finding (A-05, LOW):** No frontend route guard for admin pages. A non-admin user who directly types `/admin/overview` gets the page shell rendered, then the API call fails with 403 and the page shows an error state. This is acceptable (no data leak) but poor UX — a redirect to `/forbidden` or `/login` would be better.

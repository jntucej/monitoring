# Admin Page Inventory

## All `/admin/*` Routes (79 pages)

Grouped by domain. Each entry: route, purpose, auth model, audit status.

### Identity & Access
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/overview` | KPI dashboard (default landing) | admin+sysadmin via `withApiChain` | ✅ `dashboard-audit.md` |
| `/admin/users` | User management (list/suspend/reset) | admin+sysadmin | ✅ `user-management-audit.md` |
| `/admin/audit-logs` | Full audit trail | `requiredRole: ["admin","sysadmin"]` | ⬜ |
| `/admin/permission-policies` | Permission policy management | admin+sysadmin | ⬜ |
| `/admin/delegation-rules` | Delegation rule config | admin+sysadmin | ⬜ |
| `/admin/security-lead` | Security lead assignment | admin+sysadmin | ⬜ |

### Gates & Access Control
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/gates` | Gate device tracker + mode control | `requiredRole: ["admin","sysadmin"]` (GET/POST) | ⬜ |
| `/admin/gates/[id]` | Single gate detail | admin+sysadmin | ⬜ |
| `/admin/gates/schedule` | Gate schedule config | admin+sysadmin | ⬜ |
| `/admin/lockdown` | Emergency campus lockdown | `CREATE_ROLES: [admin,sysadmin,principal,supervisor]`; campus-wide from admin → `PENDING_PRINCIPAL` (two-person rule) | ⬜ |
| `/admin/gate-device-configuration` | Device firmware/config | admin+sysadmin | ⬜ |

### Security & Monitoring
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/alerts` | Security alerts triage | admin+sysadmin | ⬜ |
| `/admin/health` | System health (DB/Redis/services) | admin+sysadmin | ⬜ |
| `/admin/sessions` | Active session monitoring | admin+sysadmin | ⬜ |
| `/admin/security/stats` | Security event stats | admin+sysadmin | ⬜ |
| `/admin/security/lockout` | Lockout policy | admin+sysadmin | ⬜ |
| `/admin/security/password-policy` | Password policy config | admin+sysadmin | ⬜ |
| `/admin/security/ip-allowlist` | IP allowlist management | admin+sysadmin | ⬜ |
| `/admin/ueba` | UEBA anomaly detection | admin+sysadmin | ⬜ |

### Academic Management
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/academic` | Academic config | admin+sysadmin | ⬜ |
| `/admin/academic-automation` | Academic automation jobs | admin+sysadmin | ⬜ |
| `/admin/attendance` | Attendance overview | admin+sysadmin | ⬜ |
| `/admin/attendance/bulk-import` | Bulk attendance import | admin+sysadmin | ⬜ |
| `/admin/attendance/hierarchy` | Attendance hierarchy config | admin+sysadmin | ⬜ |
| `/admin/departments` | Department management | admin+sysadmin | ⬜ |
| `/admin/departments/import` | Department import | admin+sysadmin | ⬜ |
| `/admin/classes` | Class management | admin+sysadmin | ⬜ |
| `/admin/classes/[id]` | Single class detail | admin+sysadmin | ⬜ |
| `/admin/classes/[id]/timetable` | Class timetable | admin+sysadmin | ⬜ |
| `/admin/classes/lifecycle` | Class lifecycle (archive/merge) | admin+sysadmin | ⬜ |
| `/admin/faculty` | Faculty roster + assignments | admin+sysadmin | ⬜ |
| `/admin/faculty/[id]` | Single faculty detail | admin+sysadmin | ⬜ |
| `/admin/faculty-assignments` | Faculty assignment board | admin+sysadmin | ⬜ |
| `/admin/subjects` | Subject catalogue | admin+sysadmin | ⬜ |
| `/admin/academic-attendance` | Academic attendance | admin+sysadmin | ⬜ |

### Student Management
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/students` | Student roster + filters | admin+sysadmin | ⬜ |
| `/admin/students/[id]` | Single student detail | admin+sysadmin | ⬜ |
| `/admin/students/import` | Bulk student import | admin+sysadmin | ⬜ |
| `/admin/students/enrollment` | Enrollment codes | admin+sysadmin | ⬜ |
| `/admin/students/reports` | Student reports | admin+sysadmin | ⬜ |
| `/admin/students/anti-ragging` | Anti-ragging config + alerts | admin+sysadmin | ⬜ |
| `/admin/anti-ragging-config` | Anti-ragging rule config | admin+sysadmin | ⬜ |
| `/admin/alumni` | Alumni tracking | admin+sysadmin | ⬜ |

### Mess Operations
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/mess` | Mess hub (redirects to sub-pages) | admin+sysadmin | ⬜ |
| `/admin/mess/today` | Today's menu | admin+sysadmin | ⬜ |
| `/admin/mess/days` | Weekly schedule | admin+sysadmin | ⬜ |
| `/admin/mess/items` | Menu item catalogue | admin+sysadmin | ⬜ |
| `/admin/mess/analytics` | Mess analytics | admin+sysadmin | ⬜ |

### Operations & Automation
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/ops` | Operations overview | admin+sysadmin | ⬜ |
| `/admin/occupancy` | Campus occupancy | admin+sysadmin | ⬜ |
| `/admin/scheduling` | Scheduling engine | admin+sysadmin | ⬜ |
| `/admin/backup` | Backup management | admin+sysadmin | ⬜ |
| `/admin/reports` | Report generation | admin+sysadmin | ⬜ |
| `/admin/reports/[id]` | Single report | admin+sysadmin | ⬜ |
| `/admin/exceptions` | Gate scan exceptions review | admin+sysadmin | ⬜ |
| `/admin/cases` | Case management | admin+sysadmin | ⬜ |

### Communications
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/announcements` | Campus broadcast | admin+sysadmin | ⬜ |
| `/admin/circulars` | Circular management | admin+sysadmin | ⬜ |
| `/admin/events` | Event calendar | admin+sysadmin | ⬜ |
| `/admin/holidays` | Holiday config | admin+sysadmin | ⬜ |
| `/admin/notifications` | Notification config | admin+sysadmin | ⬜ |
| `/admin/notification-settings` | Notification preferences | admin+sysadmin | ⬜ |

### Analytics
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/analytics` | Analytics hub | admin+sysadmin | ⬜ |
| `/admin/analytics/advanced` | Advanced analytics | admin+sysadmin | ⬜ |
| `/admin/analytics/occupancy` | Occupancy analytics | admin+sysadmin | ⬜ |
| `/admin/analytics/predictive` | Predictive analytics | admin+sysadmin | ⬜ |
| `/admin/analytics/sustainability` | Sustainability metrics | admin+sysadmin | ⬜ |
| `/admin/analytics/traffic` | Traffic analytics | admin+sysadmin | ⬜ |
| `/admin/analytics/users` | User engagement analytics | admin+sysadmin | ⬜ |

### System Config
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/settings` | App settings (theme, locale) | admin+sysadmin | ⬜ |
| `/admin/institutional-configuration` | Institution config | admin+sysadmin | ⬜ |
| `/admin/compliance` | Compliance reporting | admin+sysadmin | ⬜ |
| `/admin/kb` | Knowledge base | admin+sysadmin | ⬜ |
| `/admin/profile/appearance` | Personal appearance settings | admin+sysadmin | ⬜ |

### Passes & Approvals
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/passes` | Gate pass management | admin+sysadmin | ⬜ |
| `/admin/approvals` | Approval workflow | admin+sysadmin | ⬜ |

### Staff
| Route | Purpose | Auth | Audited |
|-------|---------|------|---------|
| `/admin/staff` | Staff roster | admin+sysadmin | ⬜ |
| `/admin/staff/verify` | Staff verification | admin+sysadmin | ⬜ |

## Auth Model Summary

All `/api/admin/*` routes use **one of two wrappers**:

1. **`withApiChain(handler, { requiredRole: ["admin","sysadmin"] })`** — the standard path. Runs `withAuthorization` (JWT verify → role check → HMAC-signed trusted headers → rate limit) before the handler. The handler reads `ctx.auth` (verified identity) or the signed `x-user-id`/`x-user-role` headers.

2. **`withAdminMutation(handler, { ... })`** — for POST/PATCH/DELETE. Adds CSRF check + audit log on top of the auth chain.

**Key finding (U-01 RESOLVED):** `GET /api/users` uses `withApiChain` with `requiredRole: ['admin','sysadmin']` (line 574–578). The `x-user-role` header read inside `handleGet` is **injected by `withAuthorization`** from the verified JWT (line 205 of `authorization.ts`: `headers.set("x-user-role", auth.role)`). Client-supplied headers are **replaced**, not read. U-01 as originally stated is **not a vulnerability** — the header is trusted because it was overwritten by the middleware. The `requireTrustedHeaders()` HMAC check provides a second guarantee for routes that call it.

## Next Priority Pages to Audit

1. **`/admin/gates`** — most operationally critical; mode control has direct safety impact
2. **`/admin/lockdown`** — two-person rule; complex auth model
3. **`/admin/audit-logs`** — compliance; read-only but high value
4. **`/admin/alerts`** — security triage; connects to alert catalogue
5. **`/admin/students`** — student PII; data visibility boundary

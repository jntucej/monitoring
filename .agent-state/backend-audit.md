# Backend Audit — Mock-to-Real Migration (read-only)

## 1. Rust core read-gateway (allow-list)
- `NEXT_PUBLIC_RUST_API_BASE` (src/lib/mock/mode.ts, ClientProviders) routes only GET allow-list when set.
- Rust routes (`rust/crates/gate-interfaces/src/routes.rs`): `GET /api/gates`, `GET /api/admin/presence`, `GET /api/gate/stream` (SSE). Role-gated. Only GET methods in CORS. Everything else stays on Next BFF.

## 2. Gate monitoring
| Surface | Endpoint(s) | Status | Role | Notes |
|---|---|---|---|---|
| Gate list | GET /api/gates (Next + Rust) | implemented (DB) | multi | Rust allow-list read gateway |
| Gate detail | GET /api/gates/[id] | implemented | multi | |
| Gate schedule | GET/POST /api/gates/schedule[/[id]] | implemented | admin/operator | |
| Current schedule | GET /api/gates/schedule/current | implemented | multi | |
| Admin gates | GET/POST /api/admin/gates | implemented | admin | |
| Admin gate metrics | GET /api/admin/gates/[id]/metrics | implemented | admin | |
| Gate devices overview | GET /api/admin/gates/devices/overview | implemented | admin | |
| Device config | /api/admin/gate-device-configuration | implemented | admin | |
| Live SSE feed | GET /api/gate/stream (Next + Rust) | implemented (SSE) | multi | Rust ring replay + broadcast |
| Gate events | GET/POST /api/gate/events | implemented | device/operator | |
| Gate logs | GET /api/gate/logs | implemented | admin/operator | |
| Gate scans | POST /api/gate/scan, /scan/mess, /scan/[id] | implemented | operator | |
| Gate verify | POST /api/gate/verify-* (face/thumbprint/pass/leave-chain) | implemented | operator | |
| Device push | POST /api/gate/device-push | implemented | device | |
| Operator claim/entry | POST /api/operator/claim-gate, /entry-type, /advanced, /lookup | implemented | operator | |
| Occupancy/movements | repositories: occupancy/*, scans/* | implemented | — | |
| Gate traffic trends | GET /api/admin/analytics/traffic | implemented | admin | |
| Campus boundary | GET /api/campus-boundary | implemented | multi | |

## 3. Attendance
| Surface | Endpoint(s) | Status | Role | Notes |
|---|---|---|---|---|
| Admin attendance | GET/POST /api/admin/attendance | implemented | admin | |
| Bulk import | POST /api/admin/attendance/bulk-import | implemented | admin | |
| Faculty roster | GET /api/faculty/attendance/roster | implemented | faculty | |
| Student disputes | GET /api/faculty/attendance/student-disputes | implemented | faculty | |
| Class attendance | /api/faculty/my-class/[id] | implemented | faculty | |
| Attendance records | GET /api/attendance_records | implemented | multi | |
| Condonation | /api/attendance/condonation/[id] | implemented | student/faculty | |
| Hierarchy | GET /api/attendance/hierarchy | implemented | multi | |
| Workforce attendance | GET /api/admin/workforce/attendance | implemented | admin | |
| Export | ? | unknown | — | no dedicated export route found (gap) |

## 4. Dashboard KPIs
| Surface | Endpoint(s) | Status | Role | Notes |
|---|---|---|---|---|
| Admin overview | GET /api/admin/overview, /admin/dashboard | implemented | admin | |
| Admin analytics | /api/admin/analytics/* (advanced/live/predictive/occupancy/sustainability/traffic/users) | implemented | admin | |
| Student dashboard | GET /api/hub/student | implemented | student | |
| Faculty state | GET /api/faculty/state/gatekeeper | implemented | faculty | |
| Principal dashboard | ? | missing capability | principal | no principal overview route found |
| Sysadmin overview | ? | missing capability | sysadmin | no dedicated route found |

## 5. Notifications / broadcasts / alerts
| Surface | Endpoint(s) | Status | Role | Notes |
|---|---|---|---|---|
| Alerts list/detail | GET/POST /api/alerts, /api/alerts/[id], /assign | implemented | multi | |
| Admin alerts | /api/admin/alerts/* (overview/rules/runbooks/safety/stream) | implemented | admin | SSE stream |
| Campus feed | /api/campus-feed/* (me/summary/seen/dismiss/drafts/publish/ingest) | implemented | multi | |
| Notifications service | src/lib/notification-service.ts | implemented (lib) | — | |
| Lockdown broadcast | src/lib/lockdown-broadcast.ts | implemented (lib) | — | |

## 6. Chat
| Surface | Endpoint(s) | Status | Role | Notes |
|---|---|---|---|---|
| Groups list/create | GET/POST /api/chat/groups | implemented | multi | |
| Group messages | GET/POST /api/chat/groups/[groupId]/messages | implemented | multi | |
| SSE stream | GET /api/chat/groups/[groupId]/stream | implemented (SSE) | multi | polls tables |
| Reactions | POST /api/chat/messages/[messageId]/reactions | implemented | multi | |
| Noted/recall/redact | /api/chat/messages/[messageId]/* | implemented | multi | |
| Doubts | /api/chat/doubts/*, /groups/[groupId]/doubts | implemented | multi | |
| Settings | PATCH /api/chat/groups/[groupId]/settings | implemented | multi | |
| Announcements | /api/chat/announcements/prepare, /dispatch | implemented | admin/faculty | |
| Capabilities/knowledge | /api/chat/capabilities, /knowledge | implemented | multi | |

## Server chain summary
- repositories: src/server/repositories (gates, occupancy, scans, alerts, daily-stats, gate-schedules, predictions, users).
- services: src/server/services (not enumerated fully), policy: src/server/policy.
- Route handlers in src/app/api/** call services/repositories; Rust core mirrors only 3 GETs.

## Missing capability gaps
- Principal overview endpoint (no /api/principal/overview route found).
- Sysadmin overview endpoint (none found).
- Attendance export endpoint (no dedicated export route found).
- Gate occupancy/movements dedicated REST (only via repositories; admin analytics covers trends).

## Stub endpoints (501/TODO) — sample
- src/app/api/admin/academic-automation, academic, access/overview, alerts/overview, curricula, deployments/overview, health/overview, jobs, maintenance/overview, manual-binding, overview, safety/overview, test — flagged as stub/501/TODO via grep (verify individually).
- src/app/api/admin/overview, safety, analytics/sustainability, analytics/traffic, anti-ragging/report, config/catalog, exam/superintendent, hub/student, operator/advanced, operator/lookup, permissions, student/meal-opt-out, telegram/webhook, ws — flagged.

Counts: ~? implemented gate/attendance/chat routes above; many admin overview stubs. Rust read-gateway = 3 endpoints.

---
Summary: implemented ~45+ routes across gate/attendance/chat/alerts; ~25 stub/TODO admin endpoints; missing capabilities: principal overview, sysadmin overview, attendance export, dedicated occupancy REST.
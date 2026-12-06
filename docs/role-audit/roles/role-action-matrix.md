# Role Action & Data Matrix (All Roles)

> Verified against `src/app/api/*/route.ts` (HTTP method + `requiredRole`).
> "Data scope" = what the role actually sees in queries.

## 1. ADMIN (79 pages, 212 APIs)

### Actions
| Action | API | Method | Auth |
|--------|-----|--------|------|
| List all users | `/api/users` | GET | admin+sysadmin |
| Create user | `/api/users` | POST | admin+sysadmin |
| Update user (status, name, hostel) | `/api/admin/users/{id}` | PATCH | admin+sysadmin |
| Grant/revoke role (non-sysadmin) | `/api/admin/users/{id}/roles` | POST | admin+sysadmin |
| Reset user password | `/api/admin/users/{id}/reset-password` | POST | admin+sysadmin |
| Bulk import users | `/api/admin/users/bulk/validate` + `/commit` | POST | admin+sysadmin |
| Delegate time-bound role | `/api/admin/roles/delegate` | POST | admin+sysadmin (sysadmin delegation blocked for admin since L-03 fix) |
| Manage gate devices | `/api/admin/gates` | GET/POST | admin+sysadmin |
| Change gate mode | `/api/operator/mode` | POST | admin+sysadmin+supervisor (step-up) |
| Broadcast lockdown (campus→PENDING) | `/api/admin/lockdown` | POST | admin+sysadmin+principal+supervisor |
| View security alerts | `/api/admin/alerts` | GET | admin+sysadmin |
| Resolve alert | `/api/admin/alerts` | POST | admin+sysadmin |
| View audit logs (campus scope) | `/api/admin/audit-logs` | GET | admin+sysadmin |
| View audit logs (all scope) | `/api/admin/audit-logs?scope=all` | GET | **sysadmin only** |
| View/revoke sessions | `/api/admin/sessions` | GET/DELETE | admin+sysadmin |
| Revoke all sessions | `/api/admin/sessions/revoke-all` | POST | admin+sysadmin (step-up + 2nd sysadmin approval) |
| View student roster (full) | `/api/students` | GET | admin+sysadmin (+8 other roles) |
| Manage departments | `/api/departments` | GET/POST | admin+sysadmin+hod |
| Manage classes | `/api/classes` | GET/POST | admin+sysadmin+hod |
| Manage mess items/schedule | `/api/admin/mess/*` | GET/POST | TIER.MESS_INCHARGE (admin+sysadmin+principal+mess_incharge) |
| Manage announcements | `/api/admin/announcements` | GET/POST | admin+sysadmin |
| Manage circulars | `/api/admin/circulars` | GET/POST | admin+sysadmin |
| Manage holidays | `/api/admin/holidays` | POST | admin+sysadmin |
| Manage events | `/api/admin/events` | GET/POST | admin+sysadmin |
| Manage permission policies | `/api/admin/permission-policies` | GET/POST | admin+sysadmin |
| Manage notification settings | `/api/admin/notification-settings` | GET/POST | admin+sysadmin |
| Manage institutional config | `/api/admin/institutional-configuration` | GET/POST | admin+sysadmin |
| Manage subjects | `/api/admin/subjects` | GET/POST | admin+sysadmin |
| Manage support tickets | `/api/admin/support` | GET/POST | admin+sysadmin |
| Manage complaint categories | `/api/admin/complaint-categories` | GET/POST | admin+sysadmin |
| Manage cases | `/api/admin/cases` | GET/POST | admin+sysadmin |
| Manage attendance | `/api/admin/attendance` | GET/POST | admin+sysadmin |
| Bulk import attendance | `/api/admin/attendance/bulk-import` | POST | admin+sysadmin |
| Manage workflow config | `/api/admin/workflow-configuration` | GET/POST | admin+sysadmin |
| Manage anti-ragging config | `/api/admin/anti-ragging-config` | GET/POST | admin+sysadmin |
| Manage alumni | `/api/admin/alumni` | GET/POST | admin+sysadmin |
| Manage students | `/api/admin/students` | GET/POST | admin+sysadmin |
| Manage staff | `/api/staff` | GET/POST | admin+sysadmin+hod+faculty+staff |
| Manage parents | `/api/parents` | GET/POST | admin+sysadmin |
| Manage workers | `/api/workers` | GET/POST | admin+sysadmin+supervisor+operator |
| Manage visitors | `/api/admin/visitors` | GET/POST | admin+sysadmin |
| Manage student representatives | `/api/admin/student-representatives` | GET/POST | admin+sysadmin |
| Compose SMS | `/api/admin/sms/compose` | POST | admin+sysadmin |
| View SMS queue | `/api/admin/sms/queue` | GET | admin+sysadmin |
| Manage departments import | `/api/admin/departments/bulk/validate` + `/commit` | POST | admin+sysadmin |

### Data Scope
- **All users**: institution-wide (no department/class filter for admin)
- **All student PII**: full fields (name, email, phone, roll, hostel, room, admission category)
- **All gate logs**: all gates, all time
- **All alerts**: all severities
- **Audit logs**: campus scope (not "all" — that's sysadmin-only)
- **All departments, classes, faculty, staff**: institution-wide

---

## 2. SYSADMIN (101 pages, 57 APIs)

### Sysadmin-Only Actions
| Action | API | Method |
|--------|-----|--------|
| View full audit trail | `/api/admin/audit-logs?scope=all` | GET |
| Grant sysadmin role (2nd approval) | `/api/admin/users/{id}/roles` | POST |
| Lift campus lockdown (break-glass) | `/api/admin/lockdown` | DELETE |
| Quorum co-signature | `/api/sysadmin/quorum/cosign` | POST |
| View operations status | `/api/sysadmin/operations` | GET |
| View admin center | `/api/sysadmin/center` | GET |
| RLS drift detection | `/api/sysadmin/rls/drift` | GET |
| Autonomous monitoring | `/api/sysadmin/autonomous-monitoring` | GET |
| Recovery operations | `/api/sysadmin/recovery` | POST |
| Topology management | `/api/sysadmin/topology` | GET/POST |
| USB device discovery | `/api/sysadmin/usb-discovery` | GET |
| Security posture | `/api/sysadmin/security-posture` | GET |
| Feature flags | `/api/sysadmin/feature-flags` | GET/POST |
| Bot anomaly detection | `/api/sysadmin/bot/anomaly` | GET |
| Agent traces | `/api/sysadmin/agent-traces` | GET |
| Conduct policy console | `/api/sysadmin/policy-console` | GET/POST |
| Drill re-arm (two-person) | `/api/sysadmin/drills/rearm` + `/approve` | POST |
| Infrastructure monitoring | `/api/sysadmin/infrastructure` | GET |
| Database health | `/api/sysadmin/database-health` | GET |
| Redis monitoring | `/api/sysadmin/redis` | GET |
| Container monitoring | `/api/sysadmin/monitoring/containers` | GET |
| Grafana embed | `/api/sysadmin/grafana/embed` | GET |
| Deployment management | `/api/sysadmin/deployments` | GET/POST |
| Autopilot | `/api/sysadmin/autopilot` | GET |
| Job monitoring | `/api/sysadmin/worker-jobs` | GET |
| Network status | `/api/sysadmin/network` | GET |
| Services | `/api/sysadmin/services` | GET |
| Storage devices | `/api/sysadmin/storage-devices` | GET |
| Docker services | `/api/sysadmin/docker-services` | GET |
| Logs | `/api/sysadmin/logs` + `/api/sysadmin/loki-logs` | GET |
| Redis worker | `/api/sysadmin/redis-worker` | GET |
| Forecasts | `/api/sysadmin/forecasts` | GET |
| Form schemas | `/api/sysadmin/form-schemas` | GET |
| Mess overview | `/api/sysadmin/mess/overview` | GET |
| Modules | `/api/sysadmin/modules` | GET |
| Outbox replay | `/api/sysadmin/outbox/replay` | POST |
| Runtime update | `/api/sysadmin/runtime/update` | POST |
| Regulation clone | `/api/sysadmin/regulation/clone` + `/regulations/clone` | POST |
| State | `/api/sysadmin/state` | GET |
| Workspace presets | `/api/sysadmin/workspace-presets` | GET |
| Application health | `/api/sysadmin/application-health` | GET |
| Kernel health | `/api/sysadmin/kernel-health` | GET |
| Database health | `/api/sysadmin/database-health` | GET |
| Conduct | `/api/sysadmin/conduct` | GET/POST |
| Approval two-person | `/api/sysadmin/approvals/two-person` | POST |
| Automation controls | `/api/sysadmin/automation-controls` | GET/POST |
| Agent traces | `/api/sysadmin/agent-traces` | GET |
| Backup status | `/api/sysadmin/backup-status` | GET |
| Backup maintenance | `/api/sysadmin/backup-maintenance-center` | GET/POST |
| Backup repo | `/api/sysadmin/backup-repo` | GET/POST |
| USB discovery | `/api/sysadmin/usb-discovery` | GET |
| Network | `/api/sysadmin/network` | GET |
| Operations | `/api/sysadmin/operations` | GET |
| Operations agent status | `/api/sysadmin/operations/agent-status` | GET |

### Data Scope
- **All users**: institution-wide
- **All audit logs**: full unfiltered trail (scope=all)
- **Infrastructure**: DB, Redis, containers, network, storage, Docker
- **RLS policies**: can detect drift in row-level security
- **All student/faculty/gate data**: institution-wide (shares admin APIs)

---

## 3. PRINCIPAL (37 pages, 39 APIs)

### Actions
| Action | API | Method | Auth |
|--------|-----|--------|------|
| View dashboard | `/api/principal/dashboard` | GET | principal+vice_principal+admin+sysadmin |
| View institution KPIs | `/api/principal/dashboard` | GET | same |
| Approve `PENDING_PRINCIPAL` lockdown | `/api/admin/lockdown` | PATCH | principal only |
| Lift lockdown (direct) | `/api/admin/lockdown` | DELETE | principal+vice_principal(delegated)+sysadmin |
| View attention queue | `/api/principal/attention` | GET/POST | READ_ROLES/WRITE_ROLES |
| Resolve attention item | `/api/principal/attention/{id}/resolve` | POST | WRITE_ROLES |
| View escalations | `/api/principal/escalations` | GET | READ_ROLES |
| Resolve escalation | `/api/principal/escalations/{id}/resolve` | POST | WRITE_ROLES |
| View decisions | `/api/principal/decisions` | GET | READ_ROLES |
| Delegate time-bound role | `/api/principal/delegations` | GET/POST | principal+admin+sysadmin |
| View class attendance | `/api/principal/class-attendance` | GET | principal+admin+sysadmin+hod |
| View operations | `/api/principal/operations` | GET | principal+admin+sysadmin |
| Emergency broadcast | `/api/principal/emergency` | GET/POST | READ/WRITE_ROLES |
| View audit | `/api/principal/audit` | GET | principal+sysadmin |
| View catch-up | `/api/principal/catch-up` | GET | principal+admin+sysadmin |
| View digest | `/api/principal/digest` | GET | principal+vice_principal+admin+sysadmin |
| View health dashboard | `/api/principal/healthdashboard` | GET | principal+sysadmin |
| View/inbound flags | `/api/principal/inbound` | GET/POST | principal+admin+sysadmin |
| Respond to inbound flag | `/api/principal/inbound/{flagId}/respond` | POST | principal+admin+sysadmin |
| Inbox review | `/api/principal/inbox/review` | GET | principal+admin+sysadmin |
| Policy lint + dry-run | `/api/principal/policy/lint-and-dryrun` | POST | principal+admin+sysadmin |
| Policy publish/rollback | `/api/principal/policy/publish-or-rollback` | POST | principal+admin+sysadmin+vice_principal |
| Quorum sign | `/api/principal/quorum/sign` | POST | principal+admin+sysadmin |
| View retention | `/api/principal/retention` | GET | principal+vice_principal+admin+sysadmin |
| Role activity | `/api/principal/role-activity` | GET | principal+sysadmin |
| Rollover execute | `/api/principal/rollover/execute` | POST | principal+admin |
| SLA heatmap | `/api/principal/sla-heatmap` | GET | principal+admin+sysadmin |
| View state | `/api/principal/state` | GET | principal+vice_principal+admin+sysadmin |
| CSV validation preview | `/api/principal/csvvalidationpreview` | GET | — |
| Contents | `/api/principal/contents` | GET | — |
| Harness (test) | `/api/principal/harness` | POST | principal+sysadmin+admin+vice_principal |
| Mini infographic endpoints (10) | `/api/principal/mini*` | GET | — |

### Data Scope
- **All students**: institution-wide (warden-scoped active roster via `findWardenScopedStudents`)
- **All classes**: institution-wide
- **All alerts/escalations**: all severities, all departments
- **All operations**: all gates, all hostels
- **Audit**: institution-wide (not "all" scope — that's sysadmin-only)

---

## 4. HOD (25 pages, 21 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View HOD dashboard | `/api/hod/dashboard` | GET |
| View department pulse | `/api/hod/pulse` | GET |
| View department attendance | `/api/hod/students/attendance` | GET |
| View class attendance | `/api/hod/classes/{id}/attendance` | GET |
| View faculty | `/api/hod/faculty` | GET |
| View faculty classes | `/api/hod/faculty/{id}/classes` | GET |
| Set class CR (class representative) | `/api/hod/class/{id}/set-cr` | POST |
| Flexible class | `/api/hod/flexible-class/{id}` | PATCH |
| Exam review | `/api/hod/exam-review` | GET/POST |
| Contents | `/api/hod/contents` | GET |
| Schedule | `/api/hod/schedule` | GET/POST |
| Retention | `/api/hod/retention` | GET |
| Workforce | `/api/hod/workforce` | GET |
| 1-click approvals | `/api/hod/os/approvals/1click` | POST |
| Escalate to OIE | `/api/hod/os/bridge/escalate-oie` | POST |
| Reply in bridge | `/api/hod/os/bridge/reply` | POST |
| Recall circular | `/api/hod/os/circular/recall` | POST |
| Course action | `/api/hod/os/courses/action` | POST |
| Submit form | `/api/hod/os/forms/submit` | POST |
| OS state | `/api/hod/os/state` | GET |
| Attendance performance | `/api/hod/attendance/performance` | GET |

### Data Scope
- **Students**: only their department's active students (`WHERE u.department_id = $1`)
- **Classes**: only their department's classes
- **Faculty**: only their department's faculty
- **All queries scoped by `auth.departmentId`** (from JWT, not query param)

---

## 5. FACULTY (15 pages, 27 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View my classes | `/api/faculty/my-classes` | GET |
| View class detail | `/api/faculty/my-class/{id}` | GET |
| View class | `/api/faculty/class/{id}` | GET/POST |
| View attendance roster | `/api/faculty/attendance/roster` | GET |
| Patch student in roster | `/api/faculty/attendance/roster/{studentId}` | PATCH |
| View attendance | `/api/faculty/attendance` | GET |
| Take attendance | `/api/faculty/attendance/take` | POST |
| Amend attendance | `/api/faculty/attendance/amend` | POST |
| Lock attendance | `/api/faculty/attendance/lock` | POST |
| Attendance session | `/api/faculty/attendance/session` | GET/POST |
| Student disputes | `/api/faculty/attendance/student-disputes` | GET |
| View marks | `/api/faculty/marks` | GET/POST |
| Submit marks | `/api/faculty/marks/submit` | POST |
| Correct marks | `/api/faculty/marks/correct` | POST |
| View assignments | `/api/faculty/assignments` | GET/POST |
| Save evaluations | `/api/faculty/evaluations/save` | POST |
| Internal exam propose | `/api/faculty/internal-exam/propose` | GET/POST |
| View materials | `/api/faculty/materials` | GET/POST |
| Study materials | `/api/faculty/study-materials` | GET/POST |
| View mentees | `/api/faculty/mentees` | GET |
| Act on mentee | `/api/faculty/mentees/act` | POST |
| Bridge reply | `/api/faculty/bridge/reply` | POST |
| Submit form | `/api/faculty/forms/submit` | POST |
| View profile | `/api/faculty/profile` | GET |
| Gatekeeper state | `/api/faculty/state/gatekeeper` | GET |
| State | `/api/faculty/state` | GET |

### Data Scope
- **Students**: only in their assigned classes (`class_teacher_id` or `faculty_assignments`)
- **Marks/attendance**: only their classes
- **Mentees**: only their assigned mentees
- **No cross-class access**

---

## 6. STUDENT (66 pages, 35 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View dashboard | `/api/student/dashboard` | GET |
| View academic plan | `/api/student/academic-plan` | GET/POST |
| View attendance | `/api/student/attendance` | GET |
| View attendance calendar | `/api/student/attendance-calendar` | GET |
| View attendance overview | `/api/student/attendance/overview` | GET |
| View attendance threshold | `/api/student/attendance/threshold` | GET |
| Condone absence | `/api/student/attendance/condonation` | GET/POST |
| Dispute attendance | `/api/student/attendance/dispute` | POST |
| **Live attendance (confirm "I'm here")** | `/api/student/attendance/live` | GET/POST |
| View marks | `/api/student/marks` | GET |
| View assignments | `/api/student/assignments` | GET |
| View library | `/api/student/library` | GET |
| View fees | `/api/student/fees` | GET/POST |
| View scholarships | `/api/student/scholarships` | GET |
| View next exam | `/api/student/next-exam` | GET |
| View timetable | `/api/student/timetable` | GET |
| View mentor | `/api/student/mentor` | GET |
| View guardian | `/api/student/guardian` | GET |
| Link guardian | `/api/student/guardian-link` | GET/POST |
| View session | `/api/student/session-overview` + `/api/student/session-distribution` | GET |
| View subject detail | `/api/student/subject-detail` | GET |
| View me/class | `/api/student/me/class` | GET |
| View insights | `/api/student/insights` | GET |
| View state | `/api/student/state` | GET |
| View capabilities | `/api/student/capabilities` | GET |
| View curfew ack | `/api/student/curfew-acknowledge` | POST |
| View facility feedback | `/api/student/facility-feedback` | GET/POST |
| Opt-out meal | `/api/student/meal-opt-out` | GET/POST/DELETE |
| View mess bill | `/api/student/mess-bill` | GET |
| Parent visits | `/api/student/parent-visits` | GET/POST |
| Registration | `/api/student/registration` | GET/POST |
| Emergency alert | `/api/student/emergency-alert` | POST |
| Security presence | `/api/student/security-presence` | POST |

### Data Scope
- **All self-scoped**: `WHERE user_id = $1` (auth.userId) — verified across 32 of 35 routes
- **No cross-student access**

### Student-Specific Findings
| ID | Sev | Finding | Evidence |
|----|-----|---------|----------|
| STU-S1 | **Medium** | `/api/student/attendance/live` has **no `withAuthorization` wrapper** — raw `export async function GET/POST`. It accepts `studentId` from query/body and reads/writes attendance for ANY student ID from the in-memory session store. A student can confirm attendance for another student by changing the `studentId` param. (Anonymity is still blocked by the global API 401 gate in `src/middleware.ts` — "API 401s already stop data access" — so this is cross-student impersonation, not open access.) | `src/app/api/student/attendance/live/route.ts` lines 25–48; `src/middleware.ts` lines 186–190 |
| STU-S2 | **Medium** | `/api/student/capabilities` returns **hardcoded demo data** (4 students s1–s4, fixed capabilities, `demo-student` default) and reads `studentId` only to echo it back — it never looks the student up. Also has **no auth wrapper**. Any authenticated caller gets the same static demo response, so it's a placeholder, not a real capability source. | `src/app/api/student/capabilities/route.ts` lines 10, 35 |
| STU-S3 | Low | `/api/student/next-exam` is wrapped in `withAuthorization` and reads `public.system_settings` (global exam schedule) — no per-student scoping needed. Correct. | `src/app/api/student/next-exam/route.ts` |

---

## 7. OPERATOR (25 pages, 20 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View gate mode | `/api/operator/mode` | GET (now requires auth, G-02 fix) |
| Change gate mode | `/api/operator/mode` | POST (admin+sysadmin+supervisor, step-up) |
| Claim gate | `/api/operator/claim-gate` | POST |
| Set entry type | `/api/operator/entry-type` | POST |
| Report device health | `/api/operator/gate/device-health` | POST |
| Kiosk session | `/api/operator/kiosk-session` | GET/POST |
| View last scan | `/api/operator/last-scan` | GET |
| Update location | `/api/operator/location` | POST |
| Lookup person | `/api/operator/lookup` | GET |
| Manual entry | `/api/operator/manual-entry` | GET/POST |
| Batch verify passes | `/api/operator/passes/batch-verify` | POST |
| Recent scans summary | `/api/operator/recent-scans/summary` | GET |
| Register thumbprint | `/api/operator/register-thumbprint` | POST |
| Classify scan | `/api/operator/scans/{id}/category` | PATCH |
| View scan edits | `/api/operator/scans/{id}/edits` | GET |
| Security presence | `/api/operator/security-presence` | GET |
| View exit reasons | `/api/operator/stats/exit-reasons` | GET |
| View stats | `/api/operator/stats` | GET |
| View weekly stats | `/api/operator/stats/weekly` | GET |
| View transactions | `/api/operator/transactions` | GET |
| View advanced | `/api/operator/advanced` | GET |

### Data Scope
- **Gate logs**: scoped to their assigned gate (`users.gate_id`)
- **Movement logs**: their gate's in/out events
- **Stats**: their gate's daily/weekly counts

---

## 8. SUPERVISOR (20 pages, 19 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View dashboard | `/api/supervisor/dashboard` | GET |
| View assignees | `/api/supervisor/assignees` | GET |
| Manage claim codes | `/api/supervisor/claim-codes` | GET/POST/DELETE |
| View escalations | `/api/supervisor/escalations` | GET |
| View/submit feedback | `/api/supervisor/feedback` | GET/POST |
| View gate live | `/api/supervisor/gate-live` | GET |
| Replace gate device | `/api/supervisor/gates/devices/replace` | POST |
| Gate hardware health | `/api/supervisor/gates/hardware-health` | GET |
| Gate headcount | `/api/supervisor/gates/headcount` | GET |
| Guard posts CRUD | `/api/supervisor/guard-posts` | GET/POST/PATCH/DELETE |
| Guard post audit | `/api/supervisor/guard-posts/audit` | GET |
| Guards live | `/api/supervisor/guards/live` | GET |
| View retention | `/api/supervisor/retention` | GET |
| Security presence history | `/api/supervisor/security-presence/history` | GET |
| View/set shift | `/api/supervisor/shift` | GET/POST |
| Team roster | `/api/supervisor/team-roster` | GET |
| Visitors overstay | `/api/supervisor/visitors/overstay` | GET |
| Visitors pre-register | `/api/supervisor/visitors/pre-register` | GET/POST |
| Visitors watchlist | `/api/supervisor/visitors/watchlist` | GET/POST |

### Data Scope
- **Gate operations**: all gates (supervisor is operational oversight)
- **Guard posts**: all
- **Team roster**: all operators/workers
- **Visitors**: all (overstay, watchlist, pre-register)

---

## 9. GUARDIAN / PARENT (22 pages, 6 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View child list | `/api/students?parentId={me}` | GET |
| Child attendance | `/api/students/{id}/attendance` | GET |
| Child movement | `/api/students/{id}/movement` | GET |
| Child status | `/api/students/{id}/status` | GET |
| Submit pass/leave | `/api/parents/passes` | POST |
| Link/unlink | `/api/parents/link` | POST |

### Data Scope
- **Only their own children**: `WHERE parentId = auth.userId` (verified in `GET /api/students`)
- **Cannot access other families' data**

---

## 10. CARETAKER (10 pages, 7 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View duty roster | `/api/caretaker/duty` | GET |
| View maintenance | `/api/caretaker/maintenance` | GET |
| Complaints | `/api/caretaker/complaints` | GET/POST |
| Mess | `/api/caretaker/mess` | GET/POST |
| Roster | `/api/caretaker/roster` | GET |
| Students | `/api/caretaker/students` | GET |
| Workers | `/api/caretaker/workers` | GET |

### Data Scope
- **Hostel + mess + maintenance**: their assigned areas
- **Students in their hostel block**

---

## 11. OIE (10 pages, 7 APIs)

### Actions
| Action | API | Method |
|--------|-----|--------|
| View queue | `/api/oie/queue` | GET |
| View pending | `/api/oie/queue/pending` | GET |
| View escalated | `/api/oie/queue/escalated` | GET |
| Respond | `/api/oie/respond` | POST |
| View complaints | `/api/oie/complaints` | GET |
| Complaint detail | `/api/oie/complaints/{id}` | GET |

### Data Scope
- **Exam-related complaints and escalation queue**

---

## 12. Roles Without Dedicated APIs

| Role | Pages | Data Access |
|------|-------|-------------|
| `worker` | ~10 | No dedicated API routes. Uses operator APIs + time-based access rules (`DEFAULT_WORKER_ACCESS_RULE`: Mon–Sat 06:00–22:00). Shift-restricted. |
| `visitor` | ~5 | No dedicated API routes. Uses `/api/passes` (self-scoped to their own pass). |
| `deputy_warden` | ~15 | No dedicated API routes. Uses approver APIs + curfew oversight. |
| `hostel_manager` | ~10 | No dedicated API routes. Uses approver APIs + hostel/mess. |
| `mess_incharge` | ~18 | No dedicated API routes. Uses `/api/admin/mess/*` (TIER.MESS_INCHARGE includes mess_incharge + principal + admin + sysadmin). |
| `exam_branch` | ~10 | No dedicated API routes. Uses `/api/exam/*`. |
| `exam_superintendent` | ~10 | No dedicated API routes. Uses `/api/exam/*`. |
| `dean` | ~10 | No dedicated API routes. Uses approver APIs. |
| `chief_warden` | ~5 | No dedicated API routes. Uses `/api/warden/*`. |
| `controller_examinations` | ~10 | No dedicated API routes. Uses `/api/exam/*`. |
| `addl_controller_*` (×3) | ~15 | No dedicated API routes. Uses `/api/academic/*`, `/api/results/*`, `/api/automation/*`. |

---

## Summary: Who Can Do What (Critical Actions)

| Action | Admin | Sysadmin | Principal | HOD | Faculty | Student | Guardian | Operator | Supervisor |
|--------|-------|----------|-----------|-----|---------|---------|----------|----------|------------|
| Suspend user | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Grant sysadmin | ❌ | ✅ (2nd appr.) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Delegate sysadmin | ❌ (L-03 fixed) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Campus lockdown (create) | ⚠️ PENDING | ⚠️ PENDING | ✅ ACTIVE | ❌ | ❌ | ❌ | ❌ | ❌ | ⚠️ PENDING |
| Approve lockdown | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Lift lockdown | ❌ | ✅ break-glass | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View all audit | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Change gate mode | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ read | ✅ |
| Manage mess | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View own attendance | — | — | — | — | ✅ | ✅ | — | — | — |
| Take class attendance | — | — | — | ✅ | ✅ | — | — | — | — |

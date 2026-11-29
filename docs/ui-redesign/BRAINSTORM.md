# Brainstorm — problems, ideas, priorities

## UX problems discovered (evidence-based)
1. **Fragmentation**: 525 pages across 12 groups; `(approver)` alone is 14 personas
   sharing one layout. Navigation depth and sibling-route sprawl.
2. **Name-collision widgets**: `WeekBar` ×4, `StatCard` ×2, `SectionCard` ×3,
   `StatusBar` per persona. Mostly persona-specific, **not** safe blind merges.
3. **Raw tables**: 136 total; 7 lacked an `overflow-x-auto` wrapper — **all 7 fixed**.
   (`principal/passes`, `principal/decisions`, `faculty/class/[id]`,
   `sysadmin/access-keys`, `sysadmin/academic-status`,
   `principal/_shared/entityInspectionModels`, `sysadmin/…/DeploymentsContent`.)
4. **Viewport bugs**: `min-h-screen` in `SpatialPeopleMap` and `sysadmin/bot`
   (fixed → `min-h-dvh`).
5. **Keyboard-shortcut hijack**: `useKeyboardShortcuts` ignored `contentEditable` and
   fired unmodified single-char shortcuts while typing (fixed).
6. **Detail flows**: many entities only reachable by full navigation; no consistent
   drawer/inspector with deep links.
7. **Context**: some pages lack a visible identity/scope/freshness bar.

## Ideas (prioritized)
| # | Idea | Value | Effort | Status |
|---|---|---|---|---|
| 1 | Persistent command search per role | high | med | **student done** |
| 2 | Unified campus hub + detail drawer | high | med | **student done** |
| 3 | Shared `DataTable` + mobile scroll pattern everywhere | high | med | started |
| 4 | Unify `WeekBar`/`StatCard`/`SectionCard` | high | low | **done (D14)** |
| 5 | Generic `StatusBar` driven by config | med | med | rejected (D14: data-coupled per persona) |
| 11 | Principal → 5 workspaces (nav-layer fold) | high | med | brainstormed |
| 12 | Sysadmin → 6 workspaces (nav-layer fold) | high | high | brainstormed |
| 13 | Admin → 6 category landings (nav-layer fold) | high | high | brainstormed |
| 14 | Canonical-route verification (root vs grouped twins) | med | med | pending — blocks root consolidation |
| 6 | Workspace landing pages for admin/sysadmin singletons | high | high | pending |
| 7 | Consistent `ContextSituationBar` on every page | med | med | pending |
| 8 | Drawer-based entity detail + `?item=` deep links app-wide | high | high | pending |
| 9 | Fold student academics routes into one workspace | high | high | pending |
| 10 | Fold student requests/passes into one workspace | high | high | pending |

## Rejected / deferred
- **Flatten `(approver)` into one nav** — rejected: it is 14 real personas.
- **Delete duplicate routes now** — deferred: canonical source unverified.
- **New design language from scratch** — rejected: tokens are coherent; refine, don't
  replace (avoids parallel design system).
- **Decorative dashboards/charts** — rejected: no fake data.

## Group-workspace brainstorm (per-persona consolidation, 2026-11-29)

Ground rules: consolidate at the *navigation* layer (workspaces + tabs + detail
drawers); never delete routes; keep deep links (`?tab=`/`?type=`/`?item=`).

### Principal (35 pages) → 5 workspaces
| Workspace | Folds |
|---|---|
| Approvals | `approvals{,/pending,/escalated,/overdue,/delegated}` + `attention` + `decisions` + `escalations` + `passes` + `cases` + `circulars` |
| Governance | `governance` + `governance/{delegations,audit,analytics,reports}` + `os{,/policies,/oversight}` |
| People | `people{,/departments,/departments/[code],/assignment-tree,/attendance}` + `hierarchy` |
| Operations | `operations{,/gates,/gates/[id],/hostel,/incidents}` + `emergency` |
| Overview | `home` + `examinations` |

### Vice-principal (25) → 5 workspaces
Approvals (`approvals{,/pending,/all,/escalated}` + `pending-approvals` + `escalated-requests` + `delegated-responsibilities` + `decision-history` + `history{,/7-days,/30-days,/90-days}`);
Academics (`academics{,/departments,/exceptions}` + `attendance-exceptions` + `department-performance`);
Examinations (`examinations` + `examination-coordination` + `hostel-security-summaries`);
Overview (`home` + `analytics`); Account (`profile` + `hierarchy`).

### HOD (14) → 4 workspaces
Teaching (`classes` + `faculty{,/directory,/attendance}` + `students` + `student-directory` if present);
Approvals (`approvals{,/pending,/escalated}`);
Reports (`reports` + `dashboard`);
Account (`home` + `profile` + `hierarchy`).

### Faculty (20) → 5 workspaces
Teaching (`my-classes` + `class{,/ [id]}` + `subject{,/classes,/attendance,/[id]}`);
Students (`student-directory`);
Requests (`class-requests` + `correction-requests` + `request-history` + `permissions`);
Reports (`reports` + `attendance/[id]`);
Account (`dashboard` + `home` + `notifications` + `circulars` + `profile` + `hierarchy`).

### OIE (17) → 4 workspaces
Exam ops (`exam-ops` + `examination-day-access` + `exam-branch-coordination` + `regulations` + `records` + `examination-reports`);
Queue (`queue{,/pending,/escalated,/history}` + `candidate-attendance` + `access-exceptions` + `decision-history`);
Bridge (`bridge`);
Account (`home` + `profile` + `hierarchy`).

### Deputy-warden (15) → 4 workspaces
Hostel ops (`daily-overview` + `curfew{,-oversight}` + `shift-handover` + `gate-movement` + `leave-requests`);
Incidents (`complaints{,/[id]}` + `incident-reporting`);
Approvals (`delegated-approvals` + `decision-history`);
Account (`home` + `profile` + `hierarchy`).

### Guardian (15) → 4 workspaces
Child (`child` + `child-status` + `child-attendance` + `child-movement` + `movement-info` + `visit-schedule`);
Requests (`child-requests` + `request-status` + `pass-leave-submission` + `passes`);
Notifications (`notifications` + `contact-info`);
Account (`profile` + `settings`).

### Hostel-manager (12) → 4 workspaces
Operations (`rooms` + `allocation` + `residents` + `housekeeping-tasks` + `maintenance` + `resource-management`);
Complaints (`complaints{,/[id]}`);
Home (`home`);
Account (`profile` + `hierarchy`).

### Staff (12) / Caretaker (8) / EMO (4) / Hostel (4) / Exam-perms (3)
- Staff: Workday (`my-day` + `duties` + `assigned-tasks`) · Requests (`leaves` + `requests` + `request-status` + `history` + `notifications` + `circulars`) · Account (`my-profile` + `profile` + `hierarchy`).
- Caretaker: Work (`maintenance` + `mess` + `workers`) · Complaints (`complaints{,/[id]}`) · Home/Account.
- EMO: Complaints (`complaints{,/[id]}`) · Home · Account.
- Hostel: Permissions (`permissions`) · Telemetry (`bridge-and-telemetry` + `mess-and-config`) · Home.
- Exam-perms: Permissions (`permissions{,/oie,/vice-principal}`).

### Sysadmin (92) → 6 workspaces
Monitoring (`monitoring×6` + `health×2` + `kernel-health` + `alerts×2`) ·
Security (`security×2` + `security-and-topology` + `roles` + `retention-policies` + `governance` + `sessions` + `access-keys`) ·
Data & Jobs (`jobs` + `scheduling` + `redis-worker` + `system` + `maintenance` + `reports`) ·
Integrations (`webhooks` + `integrations` + `notifications` + `sms` + `subjects` + `reasons` + `support`) ·
People (`students` + `staff` + `people` + `parents` + `alumni×4` + `hostel-tickets`) ·
Config (`navigation` + `policy-console` + `runbooks` + `infrastructure` + `promotions` + ~25 singletons).

### Admin (76) → 6 workspaces
Analytics (`analytics×7` + `reports` + `sustainability`) ·
People & Access (`students×3` + `faculty×2` + `staff×2` + `users` + `parents` + `visitors` + `workers` + `roles` + `permissions-policies` + `sessions`) ·
Academics (`subjects` + `attendance×2` + `circulars`) ·
Operations (`gates×3` + `lockdown` + `passes` + `complaints×2` + `sms×2` + `workflows` + `workflow-configuration`) ·
Mess (`mess×5`) ·
Config (`settings` + `institutional-configuration` + `hierarchy` + `profile×4` + ~12 singletons).

### Operator (23) → 4 · Supervisor (22) → 5 · Mess (17) → 6
- Operator: Gate console (`page` + `transactions` + `live` if present + `manual-entry` + `mode` + `kiosk-pin` + `claim`) · Records (`gate-records` + `lookup` + `exceptions`) · Comms (`announcements` + `notifications`) · Account (`profile` + `stats` + `password` + `hierarchy`).
- Supervisor: Shift (`shift{,/live,/history,/handover}`) · Team (`team{,/shifts,/workers,/curfew}`) · Gates (`gates{,/live,/activity,/wall}`) · Response (`response{,/incidents,/escalations,/exceptions}`) · Reports/Account.
- Mess: Live ops (`live` + `scan` + `scan-v2` + `verify-token`) · Menu & Meals (`menu-management` + `meal-attendance` + `daily-meal-counts` + `special-events` + `special`) · Inventory (`inventory-stock` + `consumption-reports`) · Polls/Issues (`polls` + `mess-issues` + `operational-requests`) · Reviews (`reviews`) · Account (`profile`).

### Root (51, top-level, not `(root)` group)
Canonical-route check needed before touching: `visitor×10` + `login×3` +
`exam×5` + `settings×3` + `profile×2` + `security×2` + `circulars` + `org-map` +
`bootstrap` + `metrics` + `home/` + `about/help/support/lock/forbidden/campus/chat/mess/warden`.
Decision: **verify each top-level page against its grouped equivalent first**
(IA open question #1); group-level pages (`(ops)`, `(mess)`, `(supervisor)`,
`(operator)`, `(family)`, `(person)`, `(home)`) are canonical for their roles;
top-level twins stay as redirect-only if duplicated.

## Open hypotheses to confirm in Phase Two
- Root `campus/chat/mess/exam/settings/profile` vs grouped equivalents overlap.
  → **Evidence:** top-level `visitor/` (10 pages) has no `(visitor)` group;
  `(family)` handles PARENT/GUARDIAN. `exam/` top-level vs `(approver)/exam/`
  vs `exam-branch/` — three exam surfaces; verify canonical split before merging.
- `(approver)` sub-role folders may duplicate top-level role folders.
  → **Evidence:** top-level `faculty/` (10 pages) vs `(approver)/faculty/` (20).
  Verify which is mounted in the nav manifest before consolidation.

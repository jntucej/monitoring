# Information Architecture (proposal)

Status: **Proposal — not yet implemented.** Derived from `ROUTE_INVENTORY.md`.
Rule: never remove functionality; consolidate at the navigation/workspace layer and
keep every existing route reachable (or as a deep-link that redirects into the new
workspace).

## Principles
1. One shell per persona, not per page.
2. A role sees a small number of **workspaces**, each with tabs + a contextual
   detail drawer, instead of dozens of sibling routes.
3. Global layer = shell + breadcrumbs + command search + notifications + account.
4. Category layer = workspace overview + quick actions + persistent filters.
5. Page layer = clear title, actions, loading/empty/error, permission-aware.
6. Contextual layer = drawer/sheet for entity detail instead of full navigation.

## Global layer (shared)
- `RoleResponsiveShell` → desktop/mobile shells (already `h-dvh`).
- `RoleSearchBar` → persistent command search (student branch already wired).
- `RoleChrome` → status strip + command palette trigger.
- `ContextSituationBar` → identity/scope/freshness banner.
- Global `EntityInspector`/`GlobalEntityInspector` for cross-page entity drill-down.

## Persona workspaces (target)
| Persona | Proposed workspaces | Consolidates (examples) |
|---|---|---|
| Student | Home · Academics · Campus life · Requests & passes · Mess · Wellbeing · Profile | 53 routes → ~7 workspaces + drawers |
| Faculty (20) | Teaching · Students · Requests · Profile | class/attendance/marks/exam duties |
| HOD (14) | Department overview · Approvals · Faculty · Students | — |
| Principal (35) | Overview · Approvals · Governance · Reports · People | approvals + reports + history |
| Vice-Principal (25) | Overview · Approvals · Reports | — |
| OIE (17) | Exam operations · Permissions · Reports | — |
| Deputy-warden / Warden (15+4) | Hostel overview · Complaints · Maintenance · Occupancy | — |
| Guardian (15) | Ward overview · Fees · Attendance · Requests | — |
| Hostel-manager (12) | Operations · Resources · Complaints | — |
| Staff (12) | Tasks · Requests · Profile | — |
| Caretaker (8) | Duties · Maintenance · Reports | — |
| Admin (76) | Overview · People & access · Academics · Operations · Mess · Analytics · Config | ~35 singletons fold into Config/People |
| Sysadmin (92) | Monitoring · Security · Data & jobs · Integrations · Governance · Config | ~50 singletons fold into 6 workspaces |
| Operator (23) | Gate console · Records · Exceptions · Profile | worker pages separate persona |
| Supervisor (22) | Shift · Team · Gates · Response · Reports | dedupe WeekBar |
| Mess (17) | Live ops · Menu · Attendance · Inventory · Reports · Polls | — |
| Family/Visitor/Worker | single small shells | — |

## Consolidation decisions (proposed, pending confirmation)
- **Student** is the reference vertical slice (already partially done: campus hub).
  Next: fold `attendance*`, `marks`, `exams`, `assignments`, `library`,
  `scholarships` into **Academics**; fold `passes*`, `permissions*`, `leave-requests`,
  `class-requests`, `request-tracking` into **Requests & passes**.
- **Admin/Sysadmin**: introduce category landing pages that link to existing routes
  first (non-destructive), then merge duplicates.
- **Approver**: keep 14 sub-role workspaces; only dedupe shared widgets
  (`WeekBar`, `StatCard`, `SectionCard`).

## Navigation hierarchy
```
Shell (role)
└─ Workspace (≤7 per persona)
   ├─ Overview (summary + quick actions + saved filters)
   ├─ Tab(s) (list/queue/report)
   └─ Detail drawer (entity inspector, actions, timeline)
```
Breadcrumb: `Role / Workspace / Entity`. Deep links keep `?tab=`, `?type=`, `?item=`,
`?class_id=`, `?ward=`, `?ticket=`, `?person=` as already used across the app.

## Open questions
- Which of root-level vs grouped `campus/chat/mess/exam/settings/profile` is canonical?
- Are the `(approver)` sub-role folders duplicated by top-level role folders?
  Resolve before moving any nav entries.

## Resolved (this pass)
- Student `/student/academics` was a dead link (route does not exist). The
  consolidated entry now points to `/student/marks` (Marks & Grades is the
  academics landing in nav.ts's academic group).
- `/student/hub` renders entirely from the real `/api/hub/student` BFF
  (profile, attendance, recent passes, assignments, active lockdowns).
  No sample/fabricated entities; degraded slices surface a partial-error
  banner instead of blanking the page.
- Read-only inspector footer: a student viewing their own pass gets a real
  "Open Passes & Requests" link, not simulated approve/reject buttons.

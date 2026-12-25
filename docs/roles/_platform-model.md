# Cross-Role Platform Model (added 2026-12-25)

The model underneath every role doc changed on 2026-12-25. Every per-role doc now
shares these facts — read this first, then the role files.

## 1. One user can hold many roles (multi-role / dual-role users)

- Roles are granted via the `user_roles` junction table **and** scoped via
  `user_assignments` (workspace layer, migration `20281225000001`). A user may be
  e.g. `student` + `sysadmin` at once (real example: roll 25JJ5A1203,
  login `jadiakarshjadi1010@gmail.com`).
- `users.role` holds only the **primary** role (used for the default landing
  page). The junction `user_roles` + `user_assignments` are what the app
  actually resolves.
- `users.role` still says e.g. `sysadmin` for a dual-role user; that is by
  design — `user_roles` is the source of truth for *all* roles.

## 2. Workspace switching (how a multi-role user moves between dashboards)

- `GET /api/me/workspaces` → `{ state: NO_ACCESS | SINGLE | MULTIPLE, workspaces[], active }`
  - **SINGLE** (0/1 workspaces): no switcher UI; the user lands straight on their dashboard.
  - **MULTIPLE**: the `ProfileSwitcher` / `WorkspaceSwitcher` header control renders.
- `PATCH /api/me/active-context { workspaceId }` persists the chosen workspace to
  `workspace_preferences` (per-user). Re-reads of `/api/me/workspaces` honor it;
  the default pick (`pickActive`) skips `sysadmin`/`admin` so non-admin workspaces
  are preferred unless explicitly chosen.
- **Dashboards are derived from role + scope. No one hand-sets a page.** Granting
  a role + scope assignment *is* the dashboard.
- Workspace resolution lives in `src/lib/identity/workspace-resolver.ts`
  (0/1/N rule) and `src/lib/identity/assignment-loader.ts` (reads
  `user_assignments`, `appointments`, `teaching_assignments`,
  `organizational_memberships`).

## 3. How institutional data is updated (the agent rule)

Institutional data (classes, faculty, HODs, guardians, rooms, subjects) is **never
entered through free-form admin forms**. The operator flow is:

```
operator gives data (sheet/CSV)
  → agent VALIDATES (existing /api/admin/imports/*/validate + provisioning/imports/validate)
  → only the GAP fields are shown to the operator
  → agent COMMITS (existing .../commit endpoints, idempotent, deduped)
  → auto-wiring runs (class_id, class_rosters, appointments, guardian_links, rooms)
  → notifications fire to the accountable role (gap opened / gap cleared)
```

The LLM (agent circuit) assists; **verification (OTP, biometrics, face/thumbprint)
always stays with the human — the agent never forges it.**

## 4. Accountability — the gap register

Gaps are `notifications` rows with `event_type = 'class_config_gap'` and a
`block_key`. Detection is `NOT EXISTS` against live data, so each gap **auto-resolves**
(stops firing) the moment it's fixed; re-runs dedupe by `block_key` (no spam).

| block_key | Meaning | Accountable role |
|---|---|---|
| `gap-hod-<deptId>` | Department has no active HOD appointment | dept HOD, else sysadmin |
| `gap-faculty-<classId>` | Class has no active faculty assignment | HOD + admin |
| `gap-timetable-<classId>` | Class has no scheduled periods | HOD / faculty |
| `gap-unclassified-students` | CURRENT students with unknown branch/year | admin |
| `gap-guardian-<studentId>` *(planned)* | Student has no verified guardian link | parent + warden |
| `gap-room-<studentId>` *(planned)* | Hosteller with no assigned room | warden |

Auto-grouping (idempotent migration `20281225000005`) links every CURRENT student
to a `class` + `class_rosters` row and re-issues the gap notifications.

## 5. Role tiers (from `src/server/policy/roles.ts`)

`PUBLIC` · `SELF` · `APPROVER` (principal, vice_principal, exam_branch, oie,
hostel_manager, deputy_warden, caretaker, hod, staff, supervisor,
exam_superintendent) · `OPERATOR` (operator, principal, admin, sysadmin) ·
`ADMIN` (admin, sysadmin) · `SYSADMIN` (sysadmin) · `MESS_INCHARGE`
(mess_incharge, principal, admin, sysadmin) · `APP` (all interactive roles).

Enforcement: `withAuthorization(..., { requiredRole })` on every API route
(`src/middleware/authorization.ts`); client `<AuthGuard allowedRoles>` per page.
Mutating routes additionally go through `withMutationGuard`
(rate-limit + CSRF + trusted-headers + optional step-up re-auth `requiresStepUp`).
`gate_app` Postgres role enforces RLS row scoping.

## 6. The single agent surface

The **dark** `/sysadmin/agent-command-center` is THE agent page (consolidates
approvals, kill-switches, @agent activity trace, RAG, fleet). The **white**
`/sysadmin/bot` page is legacy and being retired into the command center. The
"rule agent" (regex tool-inference in `src/app/api/bot/chat/route.ts`) is being
removed and wired into the single agent backend `src/lib/agent/toolGateway.ts`.

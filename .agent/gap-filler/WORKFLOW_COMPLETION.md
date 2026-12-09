# Standard Record Page & Role-Aware Actions

## Goal
Every record/event in the system gets ONE standard, shareable page that shows
the full record to anyone who may view it, and exposes manage-actions only to
the roles/owners who are actually allowed to perform them.

## How it works (no per-entity page sprawl)
- **One route** serves every type: `/record/[type]/[id]`
  - `src/app/record/[type]/[id]/page.tsx`
- **Presentational shell**: `src/components/records/RecordShell.tsx`
  (RecordShell + recordHref + parseRecordRef).
- **Action model (the single source of truth for "who can do what")**:
  `src/lib/record-access.ts`
  - `actionsFor(type, record, { role, userId })` → only the actions whose
    `can()` passes (tier + ownership).
  - `viewTierFor(type)` → minimum tier to view the body.
  - `recordHref(type, id)` → canonical deep-link.
  Uses `getRoleTier` from `@/lib/alert-hierarchy`.

## What renders where
- **Body**: type-specific. `user` → presence + in/out + shift roster (from
  `/api/admin/people/:id`). `class` → teacher, room, and today's attendance
  rollup. Every other type is fetched from its canonical collection/record
  endpoint and filtered to the requested id — never fabricated (see below).
- **Actions**: buttons in the header, destructive ones confirm(). Each action
  calls its endpoint; the SERVER re-enforces authorization (the UI only decides
  what to offer).

## Canonical source per record type
| type | read source | notes |
|---|---|---|
| user | `GET /api/admin/people/:id` | person + presence + movement + shifts |
| class | `GET /api/classes/:id` | + `/api/principal/class-attendance` |
| permission / pass | `GET /api/permissions` (pass also tries `/api/passes`) | passes live in the permission ledger |
| incident | `GET /api/hostel-manager/incidents` | rows wrapped as `{ incidents }` |
| maintenance | `GET /api/admin/maintenance` | admin/sysadmin |
| shift | `GET /api/admin/shifts` | read list (GET) added; writes pre-existed |
| webhook | `GET /api/admin/webhooks` | admin/sysadmin |
| notification | `GET /api/admin/notifications`, else own `GET /api/notifications` | admins see all; everyone else their own feed |
| feature flag | `GET /api/admin/platform/feature-flags/overview` | rows wrapped as `{ items }`, keyed by flag id |
| integration | `GET /api/integrations` | admin/sysadmin |
| department | `GET /api/admin/departments` | id or code |

## Floors match the BFF auth
`viewTierFor()` now mirrors each read endpoint (maintenance/shift/webhook/
department/feature_flag/integration = admin+, incident = deputy warden+,
class = faculty+, pass = self-scoped). Previously the page let lower tiers in
and then showed a misleading "not connected" state when the BFF answered 403.

## Action wiring corrections
- Collection PATCH endpoints take the target id in the body; the page now
  merges `id` into the JSON body when the action URL has no `:id` placeholder
  (`maintenance`, `webhooks`, `notifications`, `shifts`, `departments`,
  `integrations/test`).
- DELETE endpoints that are collection-style use `?id=:id`
  (maintenance, webhooks, notifications, shifts, departments).
- Removed blind actions that could never succeed: permission "Withdraw"
  (no WITHDRAW action exists on `/api/permissions/[ticket]`), department
  "Rename" and class "Update class" (both need an input form), shift "Add"
  (needs person/weekday/time), incident "Resolve" (was posting the incident id
  to `/api/alerts/[id]`, a different resource).
- Feature flag now offers Enable/Disable based on the record's current
  `enabled`; class activate/deactivate sends the API's camelCase `isActive`.

## Known gaps (not blocking, flagged)
- **Incident escalation is dead code**: `implEscalate()` exists in
  `src/app/api/hostel-manager/incidents/route.ts` (chief warden/principal,
  DEBAR/SUSPEND) but no HTTP method exports it, so it is unreachable. Wiring it
  needs an explicit decision form (two outcomes, not one button) and an
  approval for the extra verb — left as a documented gap rather than invented.
- **No self-service cancel** for a requester's own permission ticket (the
  server supports APPROVE/REJECT/FORWARD/ESCALATE only).
- Department delete takes the raw id/code from the URL; if the record was
  reached by department code the cast to uuid depends on the DB column type.
- ~~No live BFF yet for record types~~ **Resolved for all 12 types** — each has
  a canonical source above; unknown types show an explicit "unavailable" state.
- Shift **creation** still needs a person/weekday/time form; the record page
  only offers disable/delete. `POST /api/admin/shifts` itself pre-existed.
- Per-field Steward→Owner→Custodian policy assignment and staff lab-swap /
  maintenance counter mutations remain DB/new-route work (see GAP_ANALYSIS
  Batch 11).

## Wired-in entry points (so a record is reachable everywhere)
- Staff roster (`?view=staff`): name → `/record/user/:id` (quick drawer still
  available inline).
- Principal dashboard decision: "Open profile →" → `/record/user/:requesterId`.
- Departments branch roster: rows → quick drawer (and can be linked here).

## RBAC note
Read access on `/api/admin/people/:id` includes `principal` (Data Owner).
Action buttons are additionally filtered client-side by tier/ownership, but the
authoritative check remains on each action endpoint server-side.

## Admin-level student record journey (HOD / Principal / Vice-Principal)
```
<Principal|VP>HOD Home/People/Students
  └─ Student directory (shared StudentList, rows clickable)
       └─ click a student → /<role>/students/:id  (shared StudentDetail)
            └─ StudentInfographicPanel  ←  GET /api/students/:id/overview
                 ├─ Attendance gauge (verdict thresholds)
                 ├─ P/A/L donut (30-day)
                 ├─ 14-day attendance + in/out trend (recharts)
                 ├─ Academic vs Residential (hostel) snapshot
                 └─ Today's in/out + curfew + hall-ticket verdict
```
- Single self-scoped BFF (`/api/students/:id/overview`) is the only data source;
  it degrades to "no data" states (never a 500, never fabricated).
- `StudentList` gained a `detailHrefPrefix` prop so the SAME component powers
  admin (→/admin/students/), principal (→/principal/students/), and VP
  (→/vice-principal/students/) directories without per-role copies.
- The principal People register no longer funnels students to the admin-only
  `/admin/students/:id`; it now opens `/principal/students/:id`.

## Operator / worker self-schedule journey (this batch)
The gate-staff role now has a complete read-only self-schedule loop with no
cross-role data leak:

```
Operator/Worker home
  └─ My Schedule & Post Allocation  (MySchedulePanel)
       ├─ Next post        ← GET /api/operator/my-schedule  (own security-shift post assignment)
       ├─ Upcoming shifts  ← same endpoint, upcoming[]       (published/active, own only)
       ├─ Working hours    ← same endpoint, recurrent[]      (public.shifts weekly pattern)
       └─ Recent history   ← same endpoint, recent[]         (own movement_log IN/OUT days)
```

- The single self-scoped BFF (`/api/operator/my-schedule`) is the only data
  source; the panel degrades gracefully (keeps last state, no crash) when the
  caller has 401/403 or no shifts are published yet.

**Auto-allocation (security operators):** operators are security staff. Their
post is normally *posted* by a supervisor, but when they are **nowhere posted**
they are auto-allocated to their **home-gate default post**
(`users.gate_id` → `campus_locations` → active `security_posts`, picked by post
kind priority gate > patrol > control_room > visitor_desk > sos_only, then code).
The endpoint exposes this as `default_post`, and `next_assignment` falls back to
it (tagged `source: "auto_default"`) when there is no explicit
`shift_post_assignment`. The panel renders the auto-allocated state with a
distinct "Auto-allocated · default post" badge so the operator knows they are
standing a default post, not a supervisor-posted one.
- Supervisor scheduling (`security/shifts` GET + `/publish` + `/assignments`)
  remains authoritative and unchanged — operators only *read their own slice*.
  No RBAC grant was widened; the new endpoint adds a new, self-scoped read.

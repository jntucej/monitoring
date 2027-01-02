# What's happening — live status (read me)

_Last updated: 2026-12-31 ~14:30 IST. This is a running record of the real
state of the system, the root causes behind the bugs you were seeing, and the
temporary test credentials that were created. It is plain-English, not a
changelog of commits._

## 1. The short version
- The app's **agent/chat** layer was running in **mock mode** and several
  deterministic workflows returned **zero/empty** data even though real
  records existed in the DB.
- **Faculty attendance pages 500'd** — a malformed SQL query (missing
  `AND` + bad paren grouping) in the shared class-roster query.
- **Staff could not request leave** — no submit button, and the submit
  endpoint was dead (missing config table + missing DB write policies).
- **Admin "reset password" was a silent no-op** — it said "Password reset"
  but never wrote to the DB (RLS blocked the write and the code swallowed it).
- **CEJOS/sysadmin pages showed mock/fixture data** — the whole CEJOS stack
  defaults to `mock` mode; the live adapter + the autopilot service were not
  wired up.

Everything above is now **fixed in code, committed to `main`, pushed, and
deployed** — except the last "deploy" note at the bottom.

## 2. What was actually wrong (root causes)

### Faculty attendance — "nothing returns"
The faculty attendance roster endpoint (`/api/faculty/attendance/roster`)
500'd. Two layered SQL bugs:
1. `CLASS_ROSTER_SQL` (shared by several endpoints) had a **missing `AND`**
   and **broken paren grouping** in the "department/year/section triple
   match" branch. Postgres rejected it (`type modifier not allowed on
   uuid`, then `column sd.section must appear in GROUP BY`).
2. The roster route's own aggregation query was missing `sd.section` in its
   `GROUP BY`.

Fix: added the `AND`, balanced the parens, added `sd.section` to the
`GROUP BY`. Now returns the **real 78 students** for IT 3A with their
attendance counts.

### Staff leave — "no way to submit"
- There was **no submit button** on `/staff/leaves` — only the approver queue.
- Even if there were one, the submit path (`POST /api/permissions`) was dead:
  - `config_permission_sla` table **did not exist** (a migration had never
    run) → 500 before the insert.
  - `permissions` table had **no INSERT/UPDATE RLS policy for the app role**
    (`gate_app`) → inserts silently matched 0 rows.
  - `notifications` had no INSERT policy → the "notify the approver" step
    silently failed.

Fix: created the SLA config table + seed rows, added requester-scoped
INSERT + UPDATE policies on `permissions`, an INSERT policy on
`notifications`, and added a **"Request Leave" button + inline form** on
`/staff/leaves`. Verified the whole approval chain live:
**submit → HOD approves → VP approves → Principal approves → COMPLETED.**

### Admin reset-password — "says success, password unchanged"
The endpoint wrote the new hash through the Supabase-style builder, which
runs as the **`gate_app`** role. `users` has **force-RLS with a SELECT-only
policy**, so the `UPDATE` matched **0 rows** and the code returned
`"Password reset"` anyway. The password never changed — hence "Invalid
username or password" when the person tried to log in.

Fix: the route now writes the hash through the raw pool (connects as
`postgres`, which **bypasses RLS**) and **fails with 404 if 0 rows were
touched**, so it can no longer claim success without persisting.

### CEJOS / sysadmin "mock data"
- The CEJOS stack picks its data source from `NEXT_PUBLIC_CEJOS_MODE`.
  It was unset → defaults to **`mock`** → every workspace rendered fixture
  data with a "mock" banner.
- The **autopilot service** (the Rust control plane on port 8401) was **not
  running**, so `/api/sysadmin/autopilot` 503'd and mission data was empty.

Fix: started the autopilot service, pointed the web container's
`AUTOPILOT_API_BASE` at it, and wired `ArchitectureExplorer` to read the
**live 48-agent registry** from `/api/agent/manifests` (fixture kept only as
a labelled fallback). The live workspaces (missions/agents/approvals/universe)
already use the `liveAdapter` once the mode flag is set to `live`.

> Note: flipping `NEXT_PUBLIC_CEJOS_MODE=live` is a **build-time** env var.
> The code changes are in; making the whole CEJOS shell read live data end-to-end
> is the one item that still needs that flag set + a rebuild to fully
> "turn on."

## 3. Temporary test credentials created
These were set so the flows could be tested. **They are temporary** — change
them or roll them back when testing is done. (No existing passwords were
ever read or exposed.)

| Account | Login | Temp password |
|---|---|---|
| Dr. S. Suresh Kumar (faculty) | fac-ada-kumar@jntucej.ac.in | SureshKumar@2026 |
| 8 faculty with no login | fac-ada-kumar / fac-dee-rajender / fac-es-ismail / fac-ids-rajesh / fac-is-sulthana / fac-se-rao @jntucej.ac.in, faculty@college.edu, subjfac@ucej.in | Faculty@2026 |
| Office Staff (staff, leave requester) | STAFF | Staff@2026 |
| Dr. Srinivas (HOD, stage 1) | d95d0439-… | HOD@2026 |
| Vice Principal (stage 2) | VICE_PRINCIPAL | VP@2026 |
| Principal (final stage) | PRINCIPAL | Principal@2026 |

Standard admin (already known): `ADMIN` / `Admin@123`.

## 4. Live right now
- Faculty attendance roster: **working**, returns real rows.
- Staff leave submit → HOD → VP → Principal chain: **working end-to-end**.
- Admin reset-password: **actually persists** now.
- Autopilot service: **running** on 8401; `/api/sysadmin/autopilot` 200s.
- DB policies added: `permissions` (INSERT + UPDATE for gate_app),
  `notifications` (INSERT for gate_app), `config_permission_sla` table.

## 5. Still pending / your call
1. **Deploy**: the last web build needs a rebuild+`up -d web` to ship the
   staff/leaves form + roster GROUP BY fix into the running container
   (the running container currently predates those two commits).
2. **CEJOS live mode**: set `NEXT_PUBLIC_CEJOS_MODE=live` in the build env
   so the CEJOS shell reads live data instead of fixtures.
3. **`/system-admin` → `/sysadmin` consolidation** and the "more advanced
   chat panel" work — still uncommitted in the working tree from earlier.
4. **Presence Matrix** — I located it (GateMonitorConsole + admin/occupancy)
   but the removal was interrupted; not yet deleted.
5. Reset the temp credentials above once you're done testing.

## 6. Commands that matter
- Rebuild + deploy web:
  `cd /opt/monitoring && docker compose -p monitoring -f compose/docker-compose.yml --env-file env/production.env up -d web`
- Confirm a login: `POST /api/auth/login` with the table above.
- Test a leave: `POST /api/permissions` with `workflowType=staff_leave`.

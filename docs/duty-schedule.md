# Duty Schedule — Architecture

> Live reference. Keep in sync with the code (update this doc when the
> capability matrix or data model changes).

**Created:** 2027-02-10 · **Owner:** admin · **Status:** shipped

## Purpose

Hostel duty is a **configured dataset**: which caretaker is on duty in which
building, on which weekday, during which window. This doc defines:

1. The data model (recurring pattern vs. dated instance)
2. The capability matrix (who configures what; who is read-only)
3. How each role sees the schedule in the UI
4. How to run it (migration, endpoints, pages)

It mirrors the existing `security_shifts` pattern: a **recurring pattern**
(`duty_shifts`) that gets **materialized** into dated rows
(`duty_instances`) by "publishing" a week, plus one-off/override instances
and swaps.

## Data model

| Table | What it holds | Key fields |
|---|---|---|
| `duty_shifts` | A **recurring** duty pattern: who + which block + weekday + shift type + window | `user_id`, `building_id` (→ `hostel_buildings`), `weekday` (0=Sun..6=Sat), `shift_type` (`morning`/`evening`/`night`/`full`), `start_time`, `end_time`, `enabled`, `notes` |
| `duty_instances` | A **dated, concrete** shift with a status machine | `shift_id` (nullable, back-ref to the pattern), `user_id`, `building_id`, `shift_date`, `shift_type`, `starts_at`, `ends_at`, `status` (`scheduled`/`in_progress`/`completed`/`missed`), `duty_hours` (generated), `swapped_from` |

- **Recurring** `duty_shifts` → admin **publishes** a date range → creates
  `duty_instances` rows (skipping days that already have one).
- **One-off / override** → admin writes a `duty_instances` row directly.
- **Swap between caretakers** → reassign a `duty_instances.user_id`,
  recording the original in `swapped_from`.
- **Hours on duty** ("how much are they on duty") is derived from
  `duty_instances.duty_hours` — no manual counting.

Multiple blocks + multiple caretakers slot in naturally: each caretaker is
scoped to a building via `users.assigned_hostel` → `hostel_buildings.code`.

## Capability matrix

| Capability | admin / sysadmin | caretaker / deputy_warden / hostel_manager |
|---|---|---|
| Read schedule (all blocks) | ✅ | — |
| Read schedule (own block only) | — | ✅ (auto-scoped) |
| Create / edit recurring `duty_shifts` | ✅ | ❌ |
| One-off / override instance | ✅ | ❌ |
| Publish a week (materialize recurring → instances) | ✅ | ❌ |
| Swap an instance to another caretaker | ✅ | ❌ |
| Mark own-block instances completed / missed | ✅ | ✅ |

RLS: `duty_shifts` + `duty_instances` are admin/sysadmin read/write; a
caretaker can read only instances for a building they are assigned to, and
update status only on their own block's rows.

## Endpoints

| Method + route | Who | Does |
|---|---|---|
| `GET /api/duty-schedule?from&to&building` | admin, sysadmin, caretaker, L2, L3 | recurring patterns + dated instances + stats (hours by caretaker/weekday, coverage gaps). Caretaker auto-scoped to their building |
| `POST /api/duty-schedule` `{kind:"shift"}` | admin, sysadmin | create/update a recurring pattern |
| `POST /api/duty-schedule` `{kind:"instance"}` | admin, sysadmin | add a one-off / override shift |
| `POST /api/duty-schedule` `{kind:"publish", from, to, building_code?}` | admin, sysadmin | materialize recurring → instances for a range |
| `POST /api/duty-schedule` `{kind:"swap", instance_id, new_user_id}` | admin, sysadmin | move an instance to another caretaker (audit-logged) |
| `POST /api/duty-schedule` `{kind:"complete", instance_id, status}` | admin, sysadmin, caretaker (own block) | set status to `completed` / `missed` / `in_progress` |

## Pages

- **`/admin/duty-schedule`** — caretaker × weekday matrix per block, new-shift
  form, one-off form, "Publish week" button, complete/missed actions, and
  stat tiles (caretakers on duty, hours scheduled, coverage gaps, busiest
  day). Sidebar entry is seeded by the migration into `config_navigation`.
- **`/caretaker/duty`** — "My Duty": on-duty-now banner, today's shifts with
  complete/missed, standing weekly pattern, month hours. Caretaker nav entry.

## Run it

```bash
npx tsx scripts/migrate.ts   # applies 20270210000002_duty_schedule.sql
```

Then log in as `admin`/`ADMIN` → `/admin/duty-schedule` to set recurring
shifts and publish the week; as `caretaker`/`CARETAKER` → `/caretaker/duty`
to see the scoped view.

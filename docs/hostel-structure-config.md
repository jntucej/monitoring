# Hostel Structure Configuration — Architecture

> Live reference. Keep in sync with the code (update this doc when the
> capability matrix or data model changes).

**Created:** 2027-02-10 · **Owner:** admin · **Status:** shipped

## Purpose

The hostel's physical layout — buildings, floors, rooms, beds — and the
roster of students inside it, is a **configured dataset**, not something
anyone can edit by accident. This doc defines:

1. The data model (what tables exist and what they mean)
2. The capability matrix (who can read / create / update / delete what)
3. How each role sees the structure in the UI
4. How to run it (migrations, endpoints, pages)

## Data model

| Table | What it holds | Key fields |
|---|---|---|
| `hostel_buildings` | A hostel building (code, name, gender, floors) | `code` (matches `student_details.hostel_block`), `gender`, `total_floors`, `curfew_time`, `status` |
| `hostel_rooms` | A room in a building (floor, number, capacity) | `building_id`, `floor_number`, `room_number`, `bed_capacity`, `current_occupancy`, `status`, `warden_id` |
| `student_details` (existing) | One row per student | `hostel_block`, `room_number`, `warden_id`, new `room_id` → `hostel_rooms` |
| `users.assigned_hostel` (existing) | Which building a staff role is scoped to | used for role scoping |

Seeded: `BOYS_HOSTEL` (male, 4 floors), `GIRLS_HOSTEL` (female, 4 floors).

## Capability matrix

| Capability | admin | sysadmin | hostel_manager (L3) | deputy_warden (L2) | caretaker (L1) |
|---|---|---|---|---|---|
| Read buildings + rooms | ✅ all | ✅ all | ✅ their building | ✅ their building | ✅ their building (read-only) |
| Create building | ✅ | ✅ | ❌ | ❌ | ❌ |
| Create room | ✅ | ✅ | ✅ their building | ❌ | ❌ |
| Edit room (capacity, status, warden) | ✅ | ✅ | ✅ their building | ❌ | ❌ |
| Delete room | ✅ | ✅ | ❌ | ❌ | ❌ |
| Delete building | ✅ | ✅ | ❌ | ❌ | ❌ |
| Assign student → room | ✅ | ✅ | ✅ their building | ❌ | ❌ |

Read-only roles see the roster via the scoped endpoint
`/api/hostel-roster`; admin/sysadmin manage via `/admin/hostel-structure`
and `/api/hostel-structure` (POST).

## Endpoints

| Method + path | Auth | What it does |
|---|---|---|
| `GET /api/hostel-structure` | L1–L3 + admin | List buildings (+ occupancy stats); scoped to caller's `assigned_hostel` for non-admin |
| `POST /api/hostel-structure` | admin, sysadmin | `{ kind: "building" \| "room" \| "assign", … }` — create a building, a room, or assign a student to a room |
| `GET /api/hostel-roster` | L1–L3 + admin | Full nested roster: blocks → floors → rooms → students, with occupancy summary. Scoped to caller's building. |

All three log audit events via `logAuditEvent` (actions:
`HOSTEL_BUILDING_CREATED`, `HOSTEL_ROOM_CREATED`).

## Pages

| Route | Who | What |
|---|---|---|
| `/admin/hostel-structure` | admin, sysadmin | Create buildings, create rooms, see occupancy bars |
| `/caretaker/roster` | caretaker, deputy_warden, hostel_manager, admin | Read-only live roster: students, blocks, floors, rooms, occupancy %, unassigned list |

Caretaker nav (`_shell/nav.ts`) exposes **Roster** under the Tickets group
alongside Queue / Maintenance / Audit.

## How a student gets assigned to a room

1. Admin creates the room via `/admin/hostel-structure` → "Add room".
2. Admin assigns the student:
   `POST /api/hostel-structure` with `{ kind: "assign", student_user_id, room_id, hostel_block?, room_number? }`
   (pass `room_id: null` to unassign). Audit-logged as `STUDENT_ROOM_ASSIGNED`.
3. The roster endpoint reads the link: `LEFT JOIN hostel_rooms r ON r.id = sd.room_id`.

## What "autonomous" means here

Nothing is hard-coded. The building list, room list, and roster all come
from the database. Add a new block? `POST /api/hostel-structure` → done.
Change a room's capacity? Edit the row. No code change, no deploy.

The caretaker UI reads what the admin wrote — the two are connected by the
shared data model, not by duplicated constants.

## Migration

`database/migrations/20270210000001_hostel_structure_config.sql` — creates
the two tables, adds `student_details.room_id`, sets up RLS policies,
seeds the two default buildings.

Apply with the repo's migration runner (reads `.env` for `DATABASE_URL`):

```bash
npx tsx scripts/migrate.ts          # apply pending migrations
npx tsx scripts/migrate.ts --dry-run # preview only, no writes
```

Verify it registered:

```bash
psql "$DATABASE_URL" -c "SELECT version FROM schema_migrations WHERE version LIKE '20270210%'"
```

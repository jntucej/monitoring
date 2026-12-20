# Organization Setup — departments, units, hierarchy — VERIFIED

**Status:** VERIFIED. The org/unit/facility data model is concrete (a proper hierarchy table with typed units, physical facilities, and cohorts). The *only* absent sub-surface is a self-service CRUD UI for departments — data model is present; self-service admin UI is not (scope limitation).

## Org / unit data model (concrete)
- `public.org_units` (`20270131000051_zero_hardcoding_campus_os.sql`):
  - `unit_type IN ('INSTITUTE','FACULTY','DEPARTMENT','DIVISION')`
  - `parent_id` (self-FK → hierarchy), `is_active`, `metadata JSONB`, `source_kind ('native'|'bridged')` + `source_ref`
  - `code VARCHAR(32) UNIQUE`, `name VARCHAR(255)`.
  - confidence HIGH.
- `public.facilities` (same migration):
  - `category IN ('HOSTEL_BLOCK','GATE','LAB','HALL','BUILDING','ROOM')`
  - `parent_id`, `is_active`, `config JSONB` (defaults `gender_restriction`, `curfew_time`, `requires_digital_pass`), `facility_code UNIQUE`.
  - confidence HIGH.
- `public.student_cohorts` (same migration) — grouping of students into cohorts.
- `public.hierarchy_relationships`, `public.positions`, `public.person_positions` — position/role hierarchy.
  - source: CREATE TABLE grep; confidence HIGH.

## Reference docs
- `docs/JNTUH_CEJ_ROLE_HIERARCHY.md` — JNTUH CEJ role hierarchy.
- `docs/hostel-hierarchy.md`, `docs/hostel-structure-config.md` — hostel block/faculty structure.
- `docs/feature-context-by-role.md`, `docs/page-context-by-role.md` — per-role org context.
  - confidence HIGH.

## Entity scoping (how units gate data access)
- HOD/parent/faculty queries are pinned to `auth.departmentId`, `guardian_id`, or `faculty_assignments`; EEE HOD never sees CSE data via `entity_scopes` rows.
  - source: `docs/SECURITY.md` §5; confidence HIGH.

## Scope limitation (recorded)
- No department/unit self-service CRUD API/UI found (data is managed by seed + admin reference, not a self-service Organization Manager UI).
  - searched: `src/app/api/**` for `/api/org/*` or `/api/admin/departments/*` → none; `src/lib/**` for a Department service → none.
  - The data model is fully present; the self-service surface is not. Recorded in `12-gaps/missing-evidence.md`.

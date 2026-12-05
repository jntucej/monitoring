# STATE — Person Records & Standard Record Page

## Status: READY TO BIND (code complete, DB not live this session)
Everything needed is written and type-checks. The only thing that will make it
render real data is: Postgres up + migrations applied.

## What exists and works (no live data needed)
- `GET /api/admin/people/[id]` — universal person record (null-tolerant; works
  even on a fresh DB, returns empty sub-sections).
- `POST /api/admin/shifts` (+ PATCH/DELETE) — newly added, binds the shift
  actions. Safe: returns 503 "run the migration" if the table is missing, never
  a crash.
- `/record/[type]/[id]` — the ONE standard record page.
  - Read-gated by tier; action buttons filtered by `record-access.actionsFor`.
  - Destructive buttons confirm(). "View only" chip when no actions.
  - `user` type has a full body (presence / in-out / shift roster).
- `src/lib/record-access.ts` — single source of truth for "who can do what".
- `src/components/records/RecordShell.tsx` — tidy shell (RecordSection,
  parseRecordRef).
- Entry points wired: `?view=staff` rows → `/record/user/:id`; principal
  dashboard "Open profile →".

## To go live (do this when Postgres is reachable)
```
docker exec -i gate_postgres psql -U postgres -d gate_monitor \
  < database/migrations/20270201000000_webhooks_maintenance.sql
docker exec -i gate_postgres psql -U postgres -d gate_monitor \
  < database/migrations/20270202000000_shifts.sql
```
Then log in as sysadmin → `?view=staff` → click a name.

## Remaining (optional, next)
- Add fetchers in `fetchRecord()` for non-`user` types (permission/incident/
  maintenance/…) so their bodies show real data instead of the placeholder.
- Browser-verify once DB is up.

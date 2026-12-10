# Application Evolution — STATE

## Phase
In-place improvements to student gate-history + history API (pure-Postgres dev).

## Environment
- Branch main; dev stack up (Postgres+Redis+Rust core+Next all 200/ok).
- Fixed the migrate-runner blocker: recorded my 3 manually-applied migrations
  (20271223000001, 20271224000001, 20271225000001) in schema_migrations so the
  runner skips them → `tsx scripts/migrate.ts --force` now passes (0 drift).

## Last verified
- /api/persons/[id]/history: added Postgres fallback for movement_logs (Supabase
  client returns [] in pure-Postgres dev). Endpoint now returns 10 seeded rows.
- /student/history page: interactive filters — click a day on the trend chart or a
  gate in the activity list to narrow the scan log; ActiveFilterBar shows removable
  day/gate/direction chips. tsc clean, page 200.
- /api/student/dashboard lastScan confirmed data-backed (movement_logs via Postgres).

## Next action
Commit; then inspect faculty attendance page (take-attendance autofill/recommend).

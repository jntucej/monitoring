# Application Evolution — CHANGELOG

## 2026-12-10

### Gate-history (student) — commit da06e77b
- /api/persons/[id]/history + /history/csv: Postgres-backed movement_logs
  (Supabase client returns [] in pure-Postgres dev → page showed no data).
- /student/history: trend-chart bars + activity-by-gate list are now
  click-to-filter (day/gate), with dimmed non-selected bars, active
  highlight, and removable filter chips on the ActiveFilterBar.
- Recorded 3 manually-applied migrations in schema_migrations (dev migrate
  runner was failing stack boot on re-apply).

### Faculty take-attendance — commit eb4e43d6
- /api/faculty/my-class/[id]: returns lastStatus (each student's prior mark).
- /faculty/attendance/take: prefills roster from lastStatus (once per class,
  never overwrites user edits) + "Prefilled" indicator + Clear control.

### Verification
- tsc: all touched files clean (119 pre-existing errors in unrelated files,
  unchanged from baseline).
- Gate jest: 55/55 suites, 303/303 tests pass.
- Live endpoints verified against dev Postgres (history, my-class lastStatus,
  faculty roster with real counts).

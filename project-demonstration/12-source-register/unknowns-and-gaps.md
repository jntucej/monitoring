# Unknowns and Gaps

## Missing Information
| Item | Status | Impact |
|------|--------|--------|
| catalog_face_time_policies seed rows (5 types) | UNKNOWN — table must have STUDENT/FACULTY/STAFF/WORKER/OPERATOR rows | Cron sweep silently skips if empty |
| Live DB migration apply status | UNKNOWN — 005 may not be applied to production | APIs return empty |
| terminal_heartbeats seed (device_ids) | UNKNOWN — no hardware yet | Heartbeat strip shows empty |
| Screenshot library | NOT_CAPTURED — Phase 8 pending | Evidence gaps in presentation |
| Load test results | NOT_RUN in this session | Capacity unknown |

## Assumptions (must be verified)
- `.env.local` contains valid DATABASE_URL, REDIS_URL, JWT_SECRET, CRON_SECRET
- PostgreSQL 15+ with RLS enabled
- Next.js 14+ (check `package.json` next version)

## Blocked Items
- **H0201 hardware:** Out of scope per decision; cannot demonstrate physical punch.
- **Live screenshots:** Need dev server running + seeded DB.

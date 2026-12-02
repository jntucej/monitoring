# Gate Monitor — Current Task

UNIT: U8 — COMPLETE
EVIDENCE: 90 tests; cargo build/clippy/fmt clean; git diff additive rust/ only.
  Device push + lifecycle + dedup/replay/malformed/unmapped-subject guards.

## Next safe offline units (no DB/model needed)
- Identity/user-lifecycle domain (users, roles, status, session invalidation).
- Attendance domain (class/faculty attendance, roster lock, disputes).
- KPI registry + aggregation (extend gate-domain::kpi to the real daily_stats).
- Notifications domain (mess/token, complaint, announcement write paths).
Each: domain + use-case + contract test, in-memory sources.

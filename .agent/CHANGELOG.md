# Gate Monitor — Changelog (migration only)

| DATE | UNIT | CHANGE | EVIDENCE |
|------|------|--------|----------|
| 2026-12-02 | U0 | .agent/ scaffold (10 files) + rust/ workspace (5 crates + gate-core bin) + SECURITY_CHAIN.md | 13 tests, npm typecheck green |
| 2026-12-02 | U1 | wire Config→app(); /metrics Prometheus text stub; typed AppError (existing); integration test | 15 tests; live TCP smoke: /api/health + /metrics + 404 |

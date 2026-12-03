# Gate Monitor — Changelog (migration only)

| DATE | UNIT | CHANGE | EVIDENCE |
|------|------|--------|----------|
| 2026-12-02 | U0 | .agent/ scaffold (10 files) + rust/ workspace (5 crates + gate-core bin) + SECURITY_CHAIN.md | 13 tests, npm typecheck green |
| 2026-12-02 | U1 | wire Config→app(); /metrics Prometheus text stub; typed AppError (existing); integration test | 15 tests; live TCP smoke: /api/health + /metrics + 404 |
| 2026-12-02 | U2 | gate-rbac policy engine (real role registry + scoped resources) + SQLx provider + 11 security tests | 22 tests; clippy clean |
| 2026-12-02 | U3 | JWT verify (HS256 key ring + token-class + SHA-256 device binding) + gate-interfaces chain + 14 tests | 30 tests; clippy clean |
| 2026-12-02 | U4 | gates+scan domain aligned to real schema; injectable GateSource; GET /api/gates contract test | 45 tests; clippy clean |
| 2026-12-02 | U5 | visitor/occupancy/lockdown domain + use-cases + contract routes (65 tests) | clippy clean; u64-query finding |
| 2026-12-02 | U6 | gate-events crate (ring+broadcast+sse_wire) + /api/occupancy/stream SSE | 71 tests; clippy clean |
| 2026-12-02 | U7 | gate-ai crate: ModelClient + closed-set action + policy/RBAC/audit chain | 76 tests; clippy clean |
| 2026-12-02 | U8 | gate-domain::device + application ingest + /api/gate/device-push contract + guards | 90 tests; clippy clean |
| 2026-12-03 | U9 | identity/user lifecycle: 23-role set, AccountStatus machine, session invalidation, RBAC-gated | 105 tests |
| 2026-12-03 | U10 | attendance: punctuality, dedupe-key idempotency, weekly summary, corrections | 115 tests |
| 2026-12-03 | U11 | KPI engine: registry, P50/P95/P99, escalation, role-scoped visibility | 131 tests |
| 2026-12-03 | U12 | notifications: lifecycle, preferences/quiet-hours, retry/dead-letter, role-aware | 143 tests |
| 2026-12-03 | U13 | cross-domain integration: shared ids, event/action contracts, authz, model boundary | 153 tests |
| 2026-12-03 | audit+reporting | gate-domain::audit (append-only ledger + api-metric summary) + reporting use-case + jobs model | 166 tests |

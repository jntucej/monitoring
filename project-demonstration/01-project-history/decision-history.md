# Decision History

| Date | Decision | Rationale | Source |
|------|----------|-----------|--------|
| 2026-12-11 | Migration numbered 005 (not 003) | 003_face_time_and_reconciliation + 004_presence_and_dynamic_taxonomy already exist | Commit ac73a85a |
| 2026-12-11 | Anomaly types in presence_reconciliation_flags (not new table) | Reuse existing 003 table; extend CHECK constraint | 005_monitoring_core.sql |
| 2026-12-11 | Role strings lowercase in APIs | Matches src/lib/roles.ts ROLES registry; uppercase = TS2367 | Code review |
| 2026-12-11 | withOutboxTransaction audit shape | {tenantId, actorId, actorRole, actionKey, isNotedAudit?, reason?, payloadSnapshot} | kernel/outbox.ts |
| 2026-12-11 | /warden → /principal redirect (server-side) | Warden merged into Principal structure | Commit ac73a85a |
| 2026-12-11 | LiveMusterGauge ?expand=groups | Real per-block/dept groups from taxonomy_snapshot JSONB | Commit ffee4a77 |
| 2026-12-12 | evaluateFaceTime entry point + cron sweep | Orphaned evaluator now wired; catalog-driven | Commits eef90faa, 60ddeb61 |
| 2026-12-12 | GATE_PUNCH worker writes ledger + LATE_CHECKIN watch | Closes silence-ticker loop | Commit 60ddeb61 |
| 2026-12-12 | H0201 hardware cutover out of scope | Per user directive; software layer complete | Project decisions |
| 2026-12-12 | Build requires 4GB heap | Default OOM on macOS ~3.5GB | Build logs |

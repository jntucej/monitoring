# Failure Handling — degradation, fallback, circuit-breaker behavior

**Status:** VERIFIED for the documented failure policies; several are intentional security boundaries.

## Fail-closed behaviors (by design)
- Rate limiting: if the shared store (Redis) is unreachable, credential endpoints **deny** rather than fall back to per-replica counters.
  - source: `docs/PRODUCTION-STACK.md` §4; confidence HIGH.
- Redis down → login returns 503 by design.
  - source: `docs/PRODUCTION-STACK.md` §14; confidence HIGH.
- Kiosk boot guard: `src/instrumentation.ts` **exits 1** in open-kiosk mode.
  - source: `docs/PRODUCTION-STACK.md` §7; confidence HIGH.
- Metrics endpoint fails closed when `METRICS_SCRAPE_TOKEN` unset.
  - source: `docs/PRODUCTION-STACK.md` §13 closed-2026-12-14; confidence HIGH.

## Fallback chains
- Alert delivery: Telegram → email → SMS → `alerts` table + `/status` banner.
  - source: `RUNBOOK-DR.md` failure-modes table; confidence HIGH.
- LLM circuit breaker: `llm_circuit_open` fallback (deterministic, no-LLM path).
  - source: `src/lib/kernel/llm-circuit-breaker.ts` (docs/universityos-gap-report.md); confidence HIGH.
- Postgres LISTEN/NOTIFY: on PG restart, worker reconnects; `expire_and_auto_run` polls every 5 min as fallback.
  - source: `RUNBOOK-DR.md` failure-modes; confidence HIGH.

## Gated / unfunctional by design
- Ops-agent `restart_container` / `get_container_logs` return `OPERATION_UNAVAILABLE` (worker image lacks docker CLI; `nextjs` user can't read `/var/run/docker.sock`). Intended upgrade = restricted docker broker (`docs/future-docker-broker.md`).
  - source: `docs/agents-models-workflows.md` §2; confidence HIGH.

## Autonomous self-heal + kill switches
- `restart: always` with Docker exponential backoff on all `gate_*` containers.
- Kill switches in `automation_controls` (one row per autonomous job): `auto_heal_enabled`, `auto_scale_enabled`, `auto_response_enabled`, `backup_verify_enabled`, `drill_enabled`; each autonomous job reads its row before acting.
  - source: `RUNBOOK.md`, `RUNBOOK-DR.md`, `HANDOVER.md` §6; `20270105000004_dr_automation_controls.sql`; confidence HIGH.

## Escalation on autonomous failure
- 3-strike breaker → Tier 3 escalation; escalation ladder (`escalation_contacts`): L1 sysadmin 0m (tg/email) → L2 sysadmin 15m (tg/sms) → L3 principal 60m (tg/sms/email) → L4 admin 240m (sms/email).
  - source: `HANDOVER.md` §4, `RUNBOOK-DR.md`; confidence HIGH.

## Outbox / DLQ
- `domain_outbox` + `processed_events` + `deadline_watches` (monotonic guards); outbox relay worker job (30s).
  - source: `20270131000056_autonomy_reliability.sql`, `worker/jobs/outbox_relay.js`, `docs/universityos-gap-report.md`; confidence HIGH.
- DLQ storage location / replay ownership: open question (`integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §5 "Confirm DLQ storage location + replay ownership").
  - confidence LOW → open question.

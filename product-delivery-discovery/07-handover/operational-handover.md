# Operational Handover — who runs it, how it stays up

**Status:** VERIFIED for the operational model; the autonomous layer is a major handover element.

## Autonomous operations (what the system does without a human)
- 13 autonomous cron jobs + kill-switch controls, documented in `docs/AUTONOMOUS_OPERATIONS.md` ("the 13 autonomous cron jobs + kill-switch controls").
  - source: `docs/INDEX.md` A-table; confidence HIGH.
- 35 worker interval jobs (rate-limit-cleanup, notification-dispatch/retry, infra-snapshot, infra-forecaster, slo-snapshot, rearm-automation-controls, mess-*, sos-*, presence-reconcile, backup-maintenance, outbox-relay, deadline-sweep, agent-loop, autopilot-outbox-bridge, sentinel-sweep, …).
  - source: `docs/PRODUCTION-STACK.md` §9; confidence HIGH.
- Host cron `/etc/cron.d/gate-jobs` → Caddy → `/api/cron/*` (gate-reconcile */5, leave-chain */30, complaint-triage */30, mess-reconcile 05:00, exam-eligibility-manifest 22:00, birthday-check 00:30, audit-chain 02:00, + expire-passes/sla-breach/alerts-eval/retention/audit-rotate/mess-finalize/mess-no-show-check).
  - source: `docs/PRODUCTION-STACK.md` §9; confidence HIGH.

## Self-heal
- Ops-agent (SOAR) `worker/ops-agent.mjs` binds `127.0.0.1:3002`; 7 allowlisted ops (host_diagnostics, verify_latest_backup, refresh_infra_snapshot, list_backups, retry_failed_notifications, restart_container ⚠, get_container_logs ⚠).
  - source: `docs/agents-models-workflows.md` §2; confidence HIGH.
- `restart: always` + exponential backoff on all `gate_*` containers; systemd `gate-stack.service`, `cloudflared-gate-monitor.service`, `gate-monitor-heal.service`.
  - source: `docs/PRODUCTION-STACK.md` §1, `docs/agents-models-workflows.md`; confidence HIGH.

## Static status during outage
- Caddy serves last-known-good `/status` from `status_data` volume; worker writes `/usr/share/status/status-last.json` every 60s.
  - source: `HANDOVER.md` §5, `docs/PRODUCTION-STACK.md` §2/§14; confidence HIGH.

## Open items for the operator
- Worker image not rebuilt on deploy; no automated rollback; no staging.
  - source: `docs/PRODUCTION-STACK.md` §13; confidence HIGH.

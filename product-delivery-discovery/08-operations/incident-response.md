# Incident Response

**Status:** VERIFIED — `RUNBOOK-DR.md` (Incident Response & DR companion) + `status_updates` SEV model + 10-item IR checklist.

## Severity model
- `status_updates` table: `severity IN ('SEV-1','SEV-2','SEV-3','SEV-4','RESOLVED')`, `title`, `detail`, `resolved_at`; rendered on `/status` and `/sysadmin/actions`.
  - source: `20270105000004_dr_automation_controls.sql`; confidence HIGH, VERIFIED.
- SEV-1/SEV-2 incidents write a row; the last 5 render on the Caddy-served `/status` page (survives web-down).
  - source: same migration comment + `HANDOVER.md` §5; confidence HIGH.
- `emergency_alerts`, `privileged_login_alerts`, `system_maintenance_alerts` — supporting alert tables.
  - source: CREATE TABLE grep; confidence HIGH.
- Sentinel (security intel): `security_incidents` + `sentinel_rules` (5 deterministic rules: gate-exception burst, gate-device fault, occupancy surge, login-attempt spike, privileged audit write) + `sentinel-sweep` worker (5m) + on-demand sweep endpoint.
  - source: `20271231000003_sentinel_incidents.sql`, `worker/jobs/sentinel_sweep.js`, `src/app/api/sysadmin/sentinel/*`; confidence HIGH.

## 10-item incident-response checklist (`RUNBOOK-DR.md`)
- [x] RTO/RPO 4h/1h · [x] backup frequency matches RPO · [x] quarterly restore drill · [x] monthly chaos test · [x] per-failure-mode runbooks · [x] kill-switch table · [x] 4-level escalation ladder · [x] Caddy static /status · [x] heartbeats (`worker_job_heartbeats` + `infra_snapshots`) · [x] incident log (`status_updates`) · [x] handover doc.
  - source: `RUNBOOK-DR.md`; confidence HIGH, VERIFIED.

## Autonomous failure modes of the system itself
| Component | Breaks | Symptom | Recovery |
|---|---|---|---|
| auto-heal-watchdog.sh | OOM-killed | no auto-heal | systemd Restart=always; kill switch |
| gate_worker | crash/OOM | queue grows, emails/cron stop | auto-heal restart; 3-strike → Tier 3 |
| Telegram sendMessage | network/token | alerts undelivered | email→SMS→alerts+/status fallback |
| pg LISTEN channel | PG restart | NOTIFY lost | worker reconnect; 5min poll fallback |
| infra_forecaster | no snapshots 10min | forecasts stale | predictor_stale runbook |
| gate_web | container down | no visibility | Caddy static /status |
| sysadmin | unreachable | Tier-2 approvals pile up | escalation ladder 15m/1h/4h |
  - source: `RUNBOOK-DR.md` failure-modes table; confidence HIGH.

## Kill switches
- `automation_controls` one row per autonomous job; `enabled=FALSE` from `/sysadmin/actions` stops a specific automation without code changes.
  - source: `RUNBOOK-DR.md`, `HANDOVER.md` §6; confidence HIGH.

## Escalation
- `escalation_contacts` 4-level ladder (sysadmin→principal→admin, 0/15/60/240 min).
  - source: `HANDOVER.md` §4; confidence HIGH.

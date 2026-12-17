# Server Runbook

**Status:** VERIFIED. `RUNBOOK.md` (operator), `docs/RUNBOOK.md`, `RUNBOOK-DR.md`, and `docs/runbooks/` (11 per-incident playbooks).

## Operator runbook highlights (`RUNBOOK.md` — "Login Failure Runbook")
- 5 phases: (1) server-vs-user triage via `curl /api/auth/login`, (2) `./scripts/why-login-failed.sh <login> [request-id]`, (3) credential/role SQL + lockout clear, (4) client-side (Network/Storage/Console), (5) smoke test `SMOKE_USER/SMOKE_PASS npm run test:e2e:smoke`.
  - source: `RUNBOOK.md`; confidence HIGH.
- Recovery actions: admin MFA lockout override, `auth.degraded` triage, JWT secret fix, re-seed with known PIN.
  - source: `RUNBOOK.md` recovery table; confidence HIGH.

## Per-incident playbooks (`docs/runbooks/`)
`audit-tamper`, `deploy-rollback`, `disk-free-low`, `gate-offline`, `login-failures`, `predictor-stale`, `queue-backlog`, `scan-duplicates`, `telegram-down`, `worker-down`.
  - source: `ls docs/runbooks`; confidence HIGH. (RUNBOOK-DR checklist confirms "Every autonomous failure mode has a runbook").

## Day-one login + triage
- `docker compose -f /opt/monitoring/compose/docker-compose.yml ps`; direct DB `docker exec -it gate_postgres psql -U postgres -d gate_monitor`; first sysadmin via `scripts/create-first-sysadmin.sh`.
  - source: `HANDOVER.md` §2; confidence HIGH.

## systemd services
- `gate-stack.service`, `cloudflared-gate-monitor.service`, `gate-monitor-heal.service` (systemd/ dir).
  - source: `docs/PRODUCTION-STACK.md` §1; confidence HIGH.

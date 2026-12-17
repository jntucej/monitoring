# Troubleshooting

**Status:** VERIFIED — runbooks + diagnostics tooling.

## First-response triage
- `./scripts/why-login-failed.sh <login> [request-id]` — reads user row, lockout, MFA posture, audit trail, recent logs; first failing check = the bug.
  - source: `RUNBOOK.md` Phase 2; confidence HIGH.
- `curl /api/health` → `components.services.auth` breakdown (jwt_secret / totp_encryption / system_config_readable / has_active_users).
  - source: `RUNBOOK.md` recovery table; confidence HIGH.

## Per-symptom quick reference (`docs/PRODUCTION-STACK.md` §14)
| Symptom | First check | Action |
|---|---|---|
| gate_web crash-loop | `docker logs gate_web`; `/tmp/gate-web-boot-failure.txt` | usually a missing env contract value (§7) |
| 502/503 from Cloudflare | `docker inspect gate_web` health; `docker logs gate_caddy` | `/status` still serves via Caddy |
| DB connection refused | `docker compose ps postgres`; `pg_isready` | restart postgres; check pool budget |
| Redis down | `redis-cli -a $REDIS_PASSWORD ping` | rate limiting fails closed — login 503 by design |
| Audit chain broken | `audit-chain` cron output | freeze rows, open security incident, do NOT re-run |
| Bad deploy | previous image tag / dump | re-tag previous, `up -d --force-recreate`, restore dump if schema changed |
  - source: `docs/PRODUCTION-STACK.md` §14; confidence HIGH, VERIFIED.

## Per-incident playbooks (`docs/runbooks/`)
- `worker-down`, `gate-offline`, `telegram-down`, `predictor-stale`, `queue-backlog`, `disk-free-low`, `scan-duplicates`, `audit-tamper`, `login-failures`, `deploy-rollback`.
  - source: `ls docs/runbooks`; confidence HIGH.

## Security troubleshooting
- `docs/identity/server-setup/13-troubleshooting.md` — identity/SSO-specific.
- `docs/SECURITY_CHECKLIST.md` — threat-model checklist the stack must satisfy.
  - source: `docs/INDEX.md`; confidence HIGH.

## Diagnostics tooling
- `diag.js` (repo root) — ad-hoc diagnostic script.
- `load-test.js` + `load/` — load-test artifacts.
- `scripts/check-csrf-coverage.mjs` (651 routes / 717 verbs), `check-csp-hardening.sh`, `check-rls-enforcement.sh` — compliance self-checks.
  - source: repo root + `docs/PRODUCTION-STACK.md` §10; confidence HIGH.

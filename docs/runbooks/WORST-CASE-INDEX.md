# Worst-Case Scenario Runbooks — Master Index

This document lists the worst-case scenarios for the gate-monitoring platform
and points to the runbook that manages each. Every scenario below has a
matching `docs/runbooks/<kind>.md` (or section in `RUNBOOK.md` / `RUNBOOK-DR.md`)
and a `#<kind>` anchor the dashboard's `/sysadmin/runbooks` view resolves.

## A. Infrastructure / platform
1. **Database connection refused / pool exhaustion** → `docs/runbooks/disk-free-low.md` (§3) + `RUNBOOK.md §3.1`
2. **Redis down / cache drift** → `docs/runbooks/redis-down.md`
3. **Worker down (scheduler dead)** → `docs/runbooks/worker-down.md`
4. **Gate offline / kiosk network disruption** → `docs/runbooks/gate-offline.md`
5. **Storage full / backups failing** → `docs/runbooks/disk-free-low.md`
6. **Disk forecast breach (extend_disk)** → `docs/runbooks/extend_disk.md`
7. **Error-rate forecast breach (escalation)** → `docs/runbooks/escalation.md`
8. **Predictor stale (snapshot job dead)** → `docs/runbooks/predictor-stale.md`
9. **Queue backlog (email/SMS)** → `docs/runbooks/queue-backlog.md`
10. **Scan duplicates / race conditions** → `docs/runbooks/scan-duplicates.md`
11. **Outbox relay stalled** → `docs/runbooks/worker-down.md` + `gate-cron.sh`
12. **Caddy / tunnel down** → `TUNNEL.md` + `docs/runbooks/gate-offline.md`
13. **Memory OOM / watchdog** → `scripts/memory-watchdog.sh` + `docs/runbooks/worker-down.md`
14. **Backup volume full** → `docs/runbooks/disk-free-low.md` + `scripts/external-disk-watchdog.sh`

## B. Security / integrity
15. **Audit log tampering / hash chain broken** → `docs/runbooks/audit-tamper.md`
16. **Login failure spike / brute force** → `docs/runbooks/login-failures.md`
17. **Bot session anomaly / suspension** → `docs/runbooks/telegram-sysadmin-triggers.md`
18. **IDS / security event** → `src/app/system-admin/runbooks/page.tsx` (security-alert)
19. **Credential drift** → `docs/quality/CREDENTIAL_DRIFT_RUNBOOK.md`
20. **SSO / Keycloak outage** → `docs/identity/server-setup/14-rollback-and-recovery.md`

## C. Deployment / release
21. **Bad deploy / 5xx spike post-release** → `docs/runbooks/deploy-rollback.md`
22. **Migration failure** → `docs/MIGRATION.md` + `scripts/check-migrations.sh`
23. **Cloudflared tunnel down** → `TUNNEL.md`

## D. Messaging / notifications
24. **Telegram down** → `docs/runbooks/telegram-down.md`
25. **Telegram sysadmin triggers misconfigured** → `docs/runbooks/telegram-sysadmin-triggers.md`
26. **Email dispatch stalled** → `docs/runbooks/queue-backlog.md`

## E. Data / business logic
27. **Attendance session store corruption** → `docs/attendance-implementation.md`
28. **Pass expiry / escalation stuck** → `docs/runbooks/queue-backlog.md`
29. **Mess ledger anomaly** → `docs/runbooks/worker-down.md` (mess-reconcile)
30. **Campus lifecycle stuck** → `docs/runbooks/worker-down.md`

## Universal triage checklist (run for any SEV-1/SEV-2)
```bash
# 1. Container health
docker ps --format 'table {{.Names}}\t{{.Status}}'
# 2. Web health
curl -s http://localhost:80/api/health | jq .
# 3. Postgres
docker exec gate_postgres pg_isready -U postgres -d gate_monitor
# 4. Redis
docker exec gate_redis redis-cli ping
# 5. Worker heartbeats
docker exec gate_postgres psql -U postgres -d gate_monitor -tAc \
  "SELECT job_name,last_status,now()-last_run_at FROM worker_job_heartbeats ORDER BY last_run_at;"
# 6. Recent operator_actions
docker exec gate_postgres psql -U postgres -d gate_monitor -tAc \
  "SELECT kind,status,created_at FROM operator_actions ORDER BY created_at DESC LIMIT 10;"
# 7. Telegram push test
bash scripts/telegram-notify.sh "triage ping"
```

## Escalation ladder (all scenarios)
- 15 min → sysadmin (Telegram)
- 1 hour → principal + Telegram emergency group
- 4 hours → emergency contact list (`RUNBOOK.md § Contacts`)

## Kill switches
- `auto_response_enabled` (operator_actions auto-exec)
- `auto_scale_enabled` (forecaster operator_actions creation)
- `TELEGRAM_BOT_TOKEN` unset → alerts fall back to `alerts` table + dashboard

## Verification after resolution
```bash
bash scripts/verify-post-recovery.sh
bash scripts/verify-backup.sh
bash scripts/verify-audit-chain.sh
```

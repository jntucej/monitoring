# Phase 6 — CEJ Studio Incident Runbook

**Status:** IMPLEMENTED
**Date:** 2027-01-02

---

## 1. Incident Classification

| Severity | Definition | Response Time | Escalation |
|---|---|---|---|
| SEV-1 | Complete service outage (all users affected) | 15 min | Page on-call immediately |
| SEV-2 | Major degradation (core features unavailable) | 30 min | Page on-call |
| SEV-3 | Minor degradation (non-core feature affected) | 1 hour | Ticket |
| SEV-4 | Cosmetic or non-user-impacting | 4 hours | Ticket |

---

## 2. Recovery Procedures by Failure Type

### A. Application crash (web container not healthy)

**Symptoms:** `docker compose ps` shows `monitoring-web-1` not healthy; `/api/health/live` fails.

**Steps:**
1. Check container logs: `docker logs monitoring-web-1 --tail 50`
2. Restart container: `docker compose restart web`
3. Wait for health: `docker compose ps` → `healthy`
4. Verify: `curl http://localhost:3000/api/health/live` → 200
5. If still failing, roll back to previous image (see Deployment Runbook §5)

**Automated action:** None (restart is manual to avoid masking root cause).

---

### B. Database connection failure

**Symptoms:** `/api/health/ready` returns 503 with database unhealthy.

**Steps:**
1. Verify postgres container: `docker ps | grep gate_postgres`
2. Check postgres logs: `docker logs gate_postgres --tail 50`
3. Test connectivity: `docker exec gate_postgres pg_isready -U postgres -d gate_monitor`
4. If postgres is down: `docker compose start postgres`
5. Verify: `curl /api/health/ready` → 200

**Do NOT:** Run automatic database repair, destructive cleanup, or permission changes.

---

### C. Authentication dependency outage (Keycloak)

**Symptoms:** `/api/health/deps` shows keycloak unhealthy; users cannot log in.

**Steps:**
1. Verify Keycloak reachability: `curl -k https://auth.ucej.in/realms/college/.well-known/openid-configuration`
2. Check Keycloak container: `docker ps | grep gate_keycloak`
3. If Keycloak is down: restart via its service/docker compose
4. Verify auth signing key: `getAuthSigningKey()` loads without error

**Do NOT:** Weaken authentication or authorization to restore access.

---

### D. Background worker failure

**Symptoms:** `gate_worker` not healthy; `/metrics` shows stalled queues; notifications not sent.

**Steps:**
1. Check worker logs: `docker logs gate_worker --tail 50`
2. Restart worker: `docker compose restart worker`
3. Verify: `curl <worker>:3001/health` → `{"status":"healthy"}`
4. Check queue depths: `curl <worker>:3001/metrics` → queue depths moving

---

### E. Event processing failure

**Symptoms:** `studio_events` table growing unprocessed; notification queue backed up.

**Steps:**
1. Check worker `/metrics` for queue depths
2. Check `notification_email_queue` table for stuck rows
3. Restart worker: `docker compose restart worker`
4. Check `dispatch_notifications.js` job for errors in logs

---

### F. Disk capacity exhaustion

**Symptoms:** Host disk > 85%; containers failing to write logs; backup failing.

**Steps:**
1. Check disk: `df -h`
2. Identify large directories: `du -sh /opt/monitoring/* /var/log/*`
3. The `docker-autonomous-prune.sh` (every 6h) already prunes at 85%
4. Manually prune if needed: docker image prune, container log rotation, journal vacuum
5. Verify: `df -h` shows < 80%

**Do NOT:** Delete backup files or production data to free space.

---

### G. Invalid deployment (new version broken)

**Symptoms:** Health checks fail after deploy; error rate spikes.

**Steps:**
1. Roll back to previous image tag (see Deployment Runbook §5)
2. Verify health endpoints return 200
3. Investigate root cause in logs before re-deploying

---

### H. Failed migration

**Symptoms:** Migration SQL fails; `schema_migrations` not updated; app errors on schema mismatch.

**Steps:**
1. Do NOT attempt automatic repair.
2. Review migration error in logs.
3. If data is corrupt, restore from backup (see PHASE_6_BACKUP_RECOVERY.md §6) — explicit approval required.
4. Fix migration SQL and re-run manually.

---

### I. Expired certificates

**Symptoms:** TLS errors; `campus.ucej.in` inaccessible via HTTPS.

**Steps:**
1. Check certificate expiry: `openssl s_client -connect campus.ucej.in:443 </dev/null 2>/dev/null | openssl x509 -noout -dates`
2. Certificates managed by cloudflared.service — check `systemctl status cloudflared`
3. Renew: restart cloudflared service or update tunnel token
4. Verify: `curl -k https://campus.ucej.in/api/health/live` → 200

---

### J. Backup failure

**Symptoms:** `backup-studio.sh` exits non-zero; `cron.log` shows errors.

**Steps:**
1. Check backup log: `cat /opt/monitoring/compose/backups/studio/daily/cron.log`
2. Verify postgres is running: `docker ps | grep gate_postgres`
3. Verify backup directory exists and has space: `df -h /opt/monitoring/compose/backups/`
4. Re-run backup manually: `bash scripts/ops/backup-studio.sh`
5. Verify integrity: `bash scripts/ops/verify-studio-backup.sh`

---

## 3. Automated Safe Recovery Actions

| Action | Trigger | Bounded retries | Logging | Failure state |
|---|---|---|---|---|
| docker compose restart web | Health check fails 3× | 3 attempts, 30s interval | `docker-autonomous-prune.sh` log | Alert on-call |
| docker compose restart worker | Worker /health fails | 3 attempts | Worker stderr | Alert on-call |

No automatic database repair, destructive cleanup, or permission changes.

---

## 4. Alert-to-Action Mapping

| Alert | First response | Runbook section |
|---|---|---|
| CEJStudioDown | Check `docker logs monitoring-web-1` | §2A |
| CEJStudioDbDown | Check `docker logs gate_postgres` | §2B |
| CEJStudioKeycloakDown | Check Keycloak OIDC endpoint | §2C |
| CEJStudioWorkerDown | Check `docker logs gate_worker` | §2D |
| CEJStudioDiskHigh | Run `df -h`, prune logs/images | §2F |
| CEJStudioBackupFailed | Check backup cron.log | §2J |

---

## 5. Gate Monitor — Not Affected

All recovery procedures above apply only to CEJ Studio containers (`monitoring-web-1`, `gate_worker`, CEJ Studio DB tables). Gate Monitor containers (`gate_*`) are NOT touched by any procedure in this runbook.

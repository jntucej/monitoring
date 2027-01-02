# Phase 6 — CEJ Studio Backup & Recovery

**Status:** IMPLEMENTED (backup creation + verification); RESTORE TEST BLOCKED
**Date:** 2027-01-02

---

## 1. Backup Strategy

| Data | Method | Schedule | Destination |
|---|---|---|---|
| CEJ Studio DB tables (`brainstorm_boards`, `knowledge_edges`, `studio_events`, `schema_migrations`) | `pg_dump` (plain SQL) | Daily 02:00 | `/opt/monitoring/compose/backups/studio/daily/` |
| Uploaded files/attachments | `tar -czf` of `/app/data/uploads` | Daily 02:00 | Same tarball |
| Configuration (.env, docker-compose.yml, Caddyfile, Studio source) | `tar -czf` | Daily 02:00 | Same tarball |
| Combined bundle | `studio-<timestamp>.tar.gz` | Daily 02:00 | Same directory |

## 2. Scripts

### `scripts/ops/backup-studio.sh`
- Dumps CEJ Studio tables only (not Gate Monitor tables)
- Archives uploads, config, deployment artifacts
- Combines into single tarball
- Runs gzip integrity self-check
- Retains 30 days, deletes older via `find -mtime +30 -delete`
- Respects `automation_controls.auto_backup_enabled` kill switch
- Exits 3 on failure (cron/auto-heal sees failure)

### `scripts/ops/verify-studio-backup.sh`
- Finds latest `studio-*.tar.gz`
- gzip integrity test
- tar listing non-empty
- Required components present (`studio-db-`, `studio-config-`)
- Extracts DB dump, validates SQL contains CREATE TABLE/COPY
- Checks uploads archive present if source exists
- Exits 3 on any failure

## 3. Cron (`/etc/cron.d/studio-backup`)

```
0 2 * * *   root  bash /opt/monitoring/compose/scripts/ops/backup-studio.sh
15 3 * * *  root  bash /opt/monitoring/compose/scripts/ops/verify-studio-backup.sh
0 4 * * *   root  bash /opt/monitoring/compose/scripts/ops/rotate-studio-logs.sh
```

## 4. Retention and rotation

- Backups: 30 days (`RETENTION_DAYS=30`)
- Logs: 30 days, compressed after rotation (>10 MB)
- No overlapping cron jobs; each runs once daily

## 5. Secure backup storage

- Backups stored on host filesystem under `/opt/monitoring/compose/backups/studio/daily/`
- File permissions: default umask (root-readable only)
- No secrets in backup (`.env` included — restrict directory access)
- **TODO:** Move to offsite/encrypted storage (see Limitations)

## 6. Restoration Procedure (isolated environment)

**Prerequisites:**
- A fresh PostgreSQL instance (not production)
- The backup tarball `studio-<timestamp>.tar.gz`
- CEJ Studio source code at the matching version

**Steps:**

1. Extract the backup:
   ```bash
   mkdir -p /tmp/studio-restore && tar -xzf studio-<timestamp>.tar.gz -C /tmp/studio-restore
   ```

2. Verify integrity first:
   ```bash
   gzip -t studio-<timestamp>.tar.gz
   ```

3. Restore database (into isolated/test Postgres, NOT production):
   ```bash
   psql -U postgres -d gate_monitor_test -f /tmp/studio-restore/studio-db-<timestamp>.sql
   ```

4. Restore uploads:
   ```bash
   tar -xzf studio-uploads-<timestamp>.tar.gz -C /opt/monitoring/compose/data/
   ```

5. Verify row counts match between source and restored DB.

**Recovery Point Objective (RPO):** 24 hours (daily backup at 02:00; max data loss = 1 day)

**Recovery Time Objective (RTO):** 4 hours (extract + restore DB + uploads + config + verification)

**WARNING:** Do NOT run restore against production `gate_monitor` database. This would overwrite live data.

## 7. Limitations

- Backup not yet tested by actually running `backup-studio.sh` (plan to run in non-destructive mode)
- Restoration not yet tested in isolated environment (requires explicit approval — destructive operation)
- No offsite/encrypted backup storage yet
- `.env` contains secrets — backup directory must be access-restricted

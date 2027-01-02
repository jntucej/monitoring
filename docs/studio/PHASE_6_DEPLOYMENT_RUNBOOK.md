# Phase 6 — CEJ Studio Deployment Runbook

**Status:** IMPLEMENTED (script written, not yet executed against production)
**Date:** 2027-01-02

---

## 1. Deployment Technology

Uses the deployment technology already present on the server: **Docker Compose** (`docker-compose.yml`) with image `monitoring-web:latest` and `monitoring-worker:latest`. No new platform introduced.

## 2. Pre-Deployment Checklist

Before any deployment:

- [ ] `git status` clean (no uncommitted changes in `src/`, `scripts/`, `docker-compose.yml`)
- [ ] `npm run typecheck` passes (0 TypeScript errors)
- [ ] `npm run lint` passes (0 ESLint errors)
- [ ] `npm run build` succeeds (Next.js build exits 0)
- [ ] `npm run test:ci` passes (all CI gate scripts)
- [ ] Current backup exists: `ls backups/studio/daily/` has a file from today
- [ ] `/etc/cron.d/studio-backup` installed and cron service running
- [ ] `/opt/monitoring/compose/.env` has all required variables (DATABASE_URL, REDIS_URL, KEYCLOAK_ISSUER, etc.)
- [ ] Migration files reviewed — no destructive DDL without explicit approval
- [ ] Gate Monitor containers unaffected (no changes to `gate_*` services)

## 3. Deployment Steps

```bash
# 1. Create pre-deployment backup checkpoint
bash /opt/monitoring/compose/scripts/ops/backup-studio.sh

# 2. Build the image
cd /opt/monitoring/compose
docker build -t monitoring-web:$(date +%Y%m%d) -f Dockerfile --target runner .

# 3. Tag as current
docker tag monitoring-web:$(date +%Y%m%d) monitoring-web:latest

# 4. Validate configuration
docker compose config -q

# 5. Deploy (zero-downtime via restart: always + healthcheck)
docker compose up -d web worker

# 6. Wait for health
docker compose ps  # verify monitoring-web-1 and gate_worker show healthy

# 7. Run smoke tests
curl -s http://localhost:3000/api/health/live   # expect 200
curl -s http://localhost:3000/api/health/ready   # expect 200
curl -s http://localhost:3000/api/health/deps    # expect 200
```

## 4. Migration Review

- Migrations live in `database/migrations/`
- Review each migration for destructive DDL (`DROP TABLE`, `DROP COLUMN`, `DELETE`)
- **No automatic production migrations.** Requires explicit approval.
- Run migrations manually: `docker exec gate_postgres psql -U postgres -d gate_monitor -f <migration>.sql`
- Migration history tracked in `schema_migrations` table (backed up as part of Studio backup)

## 5. Rollback Procedure

If the new version is unhealthy after deployment:

```bash
# 1. Identify previous image tag
docker images monitoring-web --format '{{.Tag}} {{.CreatedAt}}'

# 2. Roll back to previous tag
docker tag monitoring-web:<previous-tag> monitoring-web:latest
docker compose up -d web worker

# 3. Verify health
curl -s http://localhost:3000/api/health/ready  # expect 200

# 4. If DB migration was applied and is destructive, restoration from backup
#    is required (see PHASE_6_BACKUP_RECOVERY.md) — explicit approval needed.
```

Rollback does NOT revert database migrations. If a migration was applied, restore from backup instead.

## 6. Post-Deployment Smoke Tests

| Test | Command | Expected |
|---|---|---|
| Liveness | `curl /api/health/live` | 200, `{"status":"healthy"}` |
| Readiness | `curl /api/health/ready` | 200 |
| Dependency health | `curl /api/health/deps` | 200, all checks healthy |
| Worker health | `curl <worker>:3001/health` | `{"status":"healthy"}` |
| Container status | `docker compose ps` | All `healthy` |

## 7. Deployment Audit Trail

- Log each deployment to `/opt/monitoring/compose/audit/deployments.log`
- Record: timestamp, image tag, git commit, deployer, result
- Example entry:
  ```
  [2027-01-02T03:00:00Z] deploying monitoring-web:20270102 (commit abc123) by hermes-agent -> SUCCESS
  ```

## 8. Approval Requirements

Explicit approval required for:
- Production releases (any deploy to the live `campus.ucej.in` endpoint)
- Database migrations (any DDL)
- Changes to environment variables affecting auth or DB connections
- Changes to network configuration

Do NOT deploy without explicit approval for production releases.

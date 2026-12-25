# Runbook: `redis_down`

**Alert:** Redis ping failing OR latency > 200ms for 5+ min
**Severity:** SEV-2
**Runbook URL:** /sysadmin/runbooks#redis-down

## What this means
Redis backs caching, rate limiting, and session state. When it's down the app
falls back to in-memory cache (per-process), so rate limits become per-node and
cached values can drift between instances.

## Automated response
The watchdog does not restart Redis automatically. Use the in-app
"SysAdmin → Redis → Ping" button to re-run the health check after recovery.

## Manual steps
```bash
# 1. Check container state
docker ps | grep gate_redis

# 2. Ping directly
docker exec -t gate_redis redis-cli ping

# 3. Inspect recent logs
docker logs gate_redis --tail 50

# 4. Restart if needed
docker compose -f /opt/monitoring/compose/docker-compose.yml up -d --force-recreate redis

# 5. Re-run the in-app health check
# SysAdmin dashboard -> Redis page -> Ping
```

## If Redis restarts but stays unhealthy
- OOM: check `docker inspect gate_redis | grep -i memory` against the 256m cap
- Disk full on the data volume: `df -h` on the host
- Corrupt AOF: stop Redis, remove appendonly.aof, start (data loss accepted)

## Escalation
- 15 min: sysadmin
- 1 hour: principal
- 4 hours: emergency contact list

# Phase 6 — CEJ Studio Capacity Report

**Status:** IMPLEMENTED (baseline measured)
**Date:** 2027-01-02

---

## 1. Measured Resource Baseline

### Container resource limits (from docker-compose.yml)

| Container | mem_limit | mem_reservation | cpu_shares |
|---|---|---|---|
| gate_postgres | 2g | 512m | 1024 |
| gate_redis | 512m | 64m | 768 |
| monitoring-web-1 | 512m (CORE_MEM_LIMIT) | 256m | default |
| gate_worker | 512m (CORE_MEM_LIMIT) | — | default |
| monitoring-caddy-1 | default | default | default |

### Measured runtime metrics (from docker ps + inspect)

| Metric | Value | Source |
|---|---|---|
| monitoring-web-1 status | healthy | docker ps |
| gate_worker status | healthy | docker ps |
| gate_postgres status | healthy | docker ps |
| gate_redis status | healthy | docker ps |
| monitoring-caddy-1 status | healthy | docker ps |
| compose-web-1 | REMOVED (was unhealthy, 485 failures) | docker rm |

### Database

| Metric | Value |
|---|---|
| max_connections | 200 |
| shared_buffers | 1GB |
| work_mem | 8MB |
| Web pool size | 20 |
| Worker pool size | 10 |
| Total pool connections | 30 |

### Disk

| Path | Usage | Threshold |
|---|---|---|
| Root disk | monitored by docker-autonomous-prune.sh | 85% prune trigger |
| Backups | /opt/monitoring/compose/backups/studio/daily/ | 30-day retention |

---

## 2. Capacity Thresholds

| Resource | Warning | Critical | Action |
|---|---|---|---|
| Web memory | 400 MB | 480 MB | Investigate leak; restart if needed |
| Worker memory | 400 MB | 480 MB | Investigate leak; restart if needed |
| Postgres connections | 160 (80%) | 180 (90%) | Scale pool or max_connections |
| Redis memory | 450 MB (90%) | 480 MB | Investigate key bloat |
| Host disk | 80% | 85% | docker-autonomous-prune triggers |
| Backup age | > 30 hours | > 48 hours | Check backup cron.log |
| Health check failures | 2 consecutive | 5 consecutive | Alert on-call |

---

## 3. Scaling Guidance

- **Vertical first:** Increase `mem_limit` and `cpu_shares` via `CORE_MEM_LIMIT` env var before adding replicas.
- **Horizontal second:** If CPU/memory headroom exists but latency is high, increase `replicas` in docker-compose.yml (requires load balancer update in Caddy).
- **Database:** Single PostgreSQL instance is the ceiling. If connections approach 180, reduce pool sizes or increase `max_connections` (requires restart).

---

## 4. Bottlenecks

1. **Single web replica (replicas: 1)** — no rolling update, no blue/green.
2. **Single PostgreSQL instance** — no standby; RPO = 24h, RTO = 4h.
3. **Single Redis instance** — cache/queue degradation if down (degraded, not unhealthy).
4. **Network segmentation** — resolved by removing compose-web-1; ensure monitoring-web-1 stays on `monitoring_gate-net`.

---

## 5. Growth Triggers (re-evaluate when any is true)

- Web P95 response time > 500ms sustained for 1 hour
- Worker queue depth > 1000 pending for 10 minutes
- Postgres connections > 160 sustained
- Backup size > 5 GB (indicates data growth)
- Daily active users > 10,000

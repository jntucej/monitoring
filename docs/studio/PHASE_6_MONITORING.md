# Phase 6 — CEJ Studio Monitoring

**Status:** IMPLEMENTED
**Date:** 2027-01-02

---

## 1. Health Endpoint Architecture (separated tiers)

Three dedicated endpoints replace the single combined `/api/health`:

| Endpoint | Purpose | Checks | Success code | Failure code |
|---|---|---|---|---|
| `GET /api/health/live` | Liveness — is the process alive? | Process uptime only | 200 | — (never fails) |
| `GET /api/health/ready` | Readiness — can it serve requests? | PostgreSQL connectivity, auth signing key | 200 | 503 |
| `GET /api/health/deps` | Dependency health — are downstream services up? | PostgreSQL, Redis, Keycloak OIDC config | 200 (healthy/degraded) | 503 (critical dep down) |

All endpoints return machine-readable JSON with `status`, `checks`, and `timestamp`. No secrets, credentials, or infrastructure details are exposed.

## 2. What each tier checks

### Liveness (`/api/health/live`)
- Next.js process uptime (`process.uptime()`)
- No dependency calls — safe for container orchestrators to poll every few seconds

### Readiness (`/api/health/ready`)
- PostgreSQL: `SELECT 1` via `users` table head query (latency measured)
- Auth: `getAuthSigningKey()` availability
- Returns 503 if either check fails

### Dependency health (`/api/health/deps`)
- PostgreSQL: `SELECT 1` via direct `query()` (latency measured)
- Redis: `PING` with timeout, memory < 90%, replication lag < 100
- Keycloak: `/.well-known/openid-configuration` fetch (5s timeout)
- Returns 503 if PostgreSQL is down; returns 200 with `degraded` if Redis or Keycloak is down

## 3. Monitoring data sources (existing infrastructure)

| Source | What it monitors | Endpoint |
|---|---|---|
| Prometheus (mon_prometheus) | Container metrics, queue depths, API latency | :9090 |
| cAdvisor (mon_cadvisor) | Container CPU/memory/IO | :8080 |
| Node Exporter (mon_node_exporter) | Host disk, memory, network | :9100 |
| Loki (mon_loki) | Structured JSON logs from containers | :3100 |
| Alloy (mon_alloy) | Log shipping to Loki | — |
| Grafana (mon_grafana) | Dashboards | :3000 (via 100.122.7.62:3001) |
| Alertmanager (gate_alertmanager) | Alert routing | :9093 |

## 4. Prometheus targets for CEJ Studio

Add these scrape targets to the Prometheus config (existing `mon_prometheus`):

```yaml
  - job_name: 'cej-studio'
    static_configs:
      - targets: ['monitoring-web-1:3000']
    metrics_path: /api/health/deps
    scrape_interval: 15s
```

Existing targets that apply:
- `gate_web:3000` — currently DOWN (compose-web-1 removed; monitoring-web-1 is the live web)
- `gate_worker:3001` — worker /metrics (queue depths)

## 5. Alerts to configure (Alertmanager)

| Alert | Condition | Severity | Action |
|---|---|---|---|
| CEJStudioDown | `/api/health/live` returns non-200 for 2 consecutive scrapes | critical | Page on-call |
| CEJStudioNotReady | `/api/health/ready` returns 503 for 3 consecutive scrapes | critical | Page on-call |
| CEJStudioDbDown | `/api/health/deps` database = unhealthy | critical | Page on-call |
| CEJStudioRedisDown | `/api/health/deps` redis = unhealthy | warning | Ticket |
| CEJStudioKeycloakDown | `/api/health/deps` keycloak = unhealthy | warning | Ticket |
| CEJStudioBackupFailed | backup-studio.sh exit != 0 | critical | Ticket |
| CEJStudioBackupUnverified | verify-studio-backup.sh exit != 0 | warning | Ticket |
| CEJStudioDiskHigh | host disk > 85% (existing docker-autonomous-prune) | warning | Ticket |

## 6. Grafana dashboard (reuse existing infrastructure)

Create a CEJ Studio dashboard in the existing `mon_grafana` instance:
- Row 1: Health status (live/ready/deps) — single-stat panels
- Row 2: Database latency, connections, longest query
- Row 3: Redis memory %, queue depth, replication lag
- Row 4: Worker queue depths (pending/processing/failed)
- Row 5: Backup age, last backup size, verification status

Do NOT create a new monitoring platform — reuse `mon_grafana` + `mon_prometheus` + `mon_loki` already running.

## 7. Log correlation

- Frontend Studio client sends `X-Request-ID` on every API call (`src/lib/studio/studioClient.ts`)
- Edge middleware propagates `X-Request-ID` (`src/middleware.ts`)
- API chain logs `request_id` in structured JSON (`src/lib/api-chain.ts`, `src/middleware/metrics.ts`)
- `src/lib/log.ts` redacts sensitive keys (passwords, tokens, cookies, session IDs)
- Trace a request: search Loki for `request_id=<uuid>` across frontend and backend logs

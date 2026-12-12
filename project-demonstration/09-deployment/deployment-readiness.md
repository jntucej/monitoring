# Deployment Readiness

## Target Environment
- **OS:** Debian (CPU-only), 8 GB RAM
- **Runtime:** Node.js 20+ (Next.js), worker (plain pg)
- **DB:** PostgreSQL 15+ (RLS enabled)
- **Cache:** Redis (catalog TTL 60s)
- **Heap:** NODE_OPTIONS=--max-old-space-size=4096 (default OOM on macOS 3.5GB)

## Pre-Deployment Checklist
- [ ] Migration 005 applied (`005_monitoring_core.sql`)
- [ ] `terminal_heartbeats` seeded (one row per H0201 device)
- [ ] `catalog_face_time_policies` populated (5 candidate types)
- [ ] Cron jobs scheduled:
  - `GET /api/cron/silence-ticker` every 1 min (x-cron-secret)
  - `GET /api/cron/face-time-reconcile` every 1 min
  - `POST /api/cron/gate-reconcile` every 5 min
- [ ] Environment variables set (CRON_SECRET, DATABASE_URL, REDIS_URL, JWT_SECRET)
- [ ] Build passes: `NODE_OPTIONS=--max-old-space-size=4096 npm run build`
- [ ] TypeScript clean: `npx tsc --noEmit`

## Infrastructure Requirements
| Component | Spec | Source |
|-----------|------|--------|
| App server | 2 vCPU, 4 GB RAM | 8 GB target (CPU-only) |
| Worker | 1 vCPU, 1 GB RAM | pg-only Node |
| PostgreSQL | 2 vCPU, 4 GB RAM, SSD | RLS + indexes |
| Redis | 1 vCPU, 2 GB RAM | Catalog cache |
| Storage | 50 GB | Migrations + logs |

## Deployment Steps
1. Provision DB + Redis
2. Run migrations (001–005 in order)
3. Seed `terminal_heartbeats` + `catalog_face_time_policies`
4. Build & deploy Next.js app
5. Start worker (`node worker/index.mjs`)
6. Configure cron scheduler (systemd/cron/cron-service)
7. Verify: `/api/presence/matrix`, `/api/anomalies`, `/api/muster/active`

## Rollback
- Migrations: `DOWN` scripts not provided; backup DB before apply.
- App: Deploy previous image; catalog version pinned.

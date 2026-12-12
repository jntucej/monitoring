# Infrastructure Requirements

## Hardware (8 GB RAM CPU-only Debian)
| Service | CPU | RAM | Disk | Notes |
|---------|-----|-----|------|-------|
| Next.js app | 2 vCPU | 4 GB | 10 GB | Build needs 4GB heap |
| Worker | 1 vCPU | 1 GB | 2 GB | pg-only Node |
| PostgreSQL | 2 vCPU | 4 GB | 20 GB | SSD; RLS + indexes |
| Redis | 1 vCPU | 2 GB | 2 GB | Catalog cache |
| **Total** | **6 vCPU** | **11 GB** | **34 GB** | **Exceeds 8 GB — swap or separate VMs** |

> Note: 8 GB target means PostgreSQL + Redis on separate VM, or swap configured.

## Network
- App → DB: internal VPC, TLS
- App → Redis: internal, TLS
- Worker → DB: internal, TLS
- Public: HTTPS only (Cloudflare/Vercel/ALB)

## Security
- All secrets in env vars (no `.env` in image)
- Database user: least privilege (RLS enforced)
- Worker: separate DB role
- Cron endpoints: x-cron-secret header required

## Monitoring
- `/api/monitoring/heartbeats` — terminal uptime
- `/api/analytics/occupancy` — campus occupancy
- Worker logs → stdout (systemd/journald)

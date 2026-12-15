# 01 — Server Inventory

## A. Hardware

| Item | Value |
|---|---|
| Hostname | `cejtest` (Tailscale: `cejtest.tail374271.ts.net`) |
| CPU | Intel i7-12700 — 12 cores / 20 threads |
| Architecture | x86_64 |
| RAM | 15.6 GiB |
| Swap | not configured |
| GPU | none |
| Disk | 724 GB NVMe, ~580 GB free |
| Network | 117.240.234.38 (public), Tailscale 100.x.x.x |
| Time sync | systemd-timesyncd active |

## B. Operating System

| Item | Value |
|---|---|
| Distribution | Debian 13 (trixie) |
| Kernel | 6.12.113+deb13-amd64 |
| Package manager | apt |
| AppArmor | enabled |
| Firewall | UFW active |
| Timezone | IST (UTC+05:30) |
| Users | root, deploy (if exists) |

## C. Docker

| Item | Value |
|---|---|
| Docker Engine | v27+ (containerd) |
| Compose | v2 (docker compose plugin) |
| Networks | `gate-net` (bridge, private), `mon-net` |
| Images in use | 19 (6.0 GB total) |
| Volumes | 18 (4.5 GB total) |
| Build cache | 2.7 GB (reclaimable) |

## D. Running Containers (21)

### Gate Monitor stack (`/opt/monitoring/compose/docker-compose.yml`)
| Container | Image | Role |
|---|---|---|
| gate_postgres | supabase/postgres:17.6.1.136 | Primary DB |
| gate_redis | redis:7-alpine | Cache + events |
| gate_web | monitoring-web:latest | Next.js app (:3000) |
| gate_worker | monitoring-worker:latest | Cron + webhook (:3001) |
| gate_migrate | monitoring-web:latest | One-shot migrations |
| gate_caddy | caddy:2-alpine | Reverse proxy (:80/:443) |
| gate_llm_proxy | node:20-alpine | LLM bridge to host Ollama (:11434) |
| gate_falco | falcosecurity/falco-no-driver:latest | Security scanner (restart loop) |
| gate_prometheus | prom/prometheus:v3.1.0 | Metrics |
| gate_alertmanager | prom/alertmanager:v0.28.1 | Alerts |
| gate_cadvisor | gcr.io/cadvisor/cadvisor:v0.51.0 | Container metrics |
| gate_node_exporter | prom/node-exporter:v1.8.2 | Host metrics |
| gate_autopilot | debian:bookworm-slim | Autopilot daemon |
| cloudflare-ddns | favonia/cloudflare-ddns:latest | DDNS (home.ucej.in) |

### Monitoring stack (`/opt/server-monitoring/docker-compose.yml`)
| Container | Image |
|---|---|
| mon_prometheus | prom/prometheus |
| mon_grafana | grafana/grafana:11.5.1 |
| mon_loki | grafana/loki:3.4.1 |
| mon_alloy | grafana/alloy:v1.7.1 |
| mon_cadvisor | gcr.io/cadvisor/cadvisor |
| mon_node_exporter | prom/node-exporter |
| mon_postgres_exporter | prometheuscommunity/postgres-exporter |
| mon_redis_exporter | oliver006/redis_exporter |

## E. Application Inventory

| Project | Path | Technology | Status |
|---|---|---|---|
| Gate Monitor (JNTUH UCEJ) | `/opt/monitoring/compose/` | Next.js 16 + PostgreSQL | Active, deployed |
| UniversityOS / AutoPilot | `/opt/autopilot/` | Rust + Axum + Tokio | In development |
| AutoPilot (gate variant) | `/opt/monitoring/autopilot/` | Rust workspace | In development |
| Sentinella | `/root/sentinella/` | JS/TS + Python monorepo | In development |
| Rust coexistence core | `/root/monitoring/rust/` | Rust workspace | In development |
| LLM proxy | `gate_llm_proxy` container | Node 20 | Active |

## F. Rust Workspace

```
/opt/autopilot/
  Cargo.toml          # workspace root
  crates/
    api/              # Axum HTTP API
    domain/           # Business logic
    infra/            # Postgres, Redis, S3
    cli/              # Command-line tools
  migrations/
  deploy/
  config/

/root/monitoring/rust/
  Cargo.toml
  contracts/
  crates/
```

AutoPilot is deployed as `gate_autopilot` container (debian:bookworm-slim, runs Rust binary).

## G. Backups

| Method | Frequency | Storage |
|---|---|---|
| `pg_dump -Fc` via `backup-postgres.sh` | Daily cron | 1.9 TB mount |
| Restic (backup-runner.mjs) | On-demand | Local + offsite |
| `verify-backup.sh` | Quarterly drill | — |

## H. Cloudflare

| Component | Status |
|---|---|
| Hostname | campus.ucej.in, hooks.ucej.in |
| Tunnel | Host-mode cloudflared (systemd service) |
| DDNS | `cloudflare-ddns` container (home.ucej.in → 117.240.234.38) |
| TLS | Cloudflare → Caddy (:443) |

## I. Known Issues

| Issue | Severity |
|---|---|
| `gate_falco` restart loop (`-K /host/boot` arg error) | Medium |
| `gate_caddy` cap_drop list (fixed in new commit) | Low |
| No GHCR-based deploy yet (local build only) | Medium |
| `postgres:16` / `postgres:17` generic images cleaned | Resolved |
| Two Red Panda cron routes (fixed in new commit) | Resolved |

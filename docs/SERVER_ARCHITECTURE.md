# Gate Monitor - Server Architecture & Container Topology

## 1. Overview
Gate Monitor is deployed as an autonomous, self-hosted containerized
appliance on Debian 13 (Trixie). All cloud dependencies (Supabase, Vercel,
Upstash) have been eliminated in favor of containerized native PostgreSQL
(supabase/postgres 17.6.1.136), Redis 7, Caddy 2, Next.js Standalone
Runner, and a Node.js Background Worker.

> 2026-11: Postgres moved to the `supabase/postgres:17.6.1.136` image —
> plain `postgres:*` + the Supabase extension stack (pgcrypto etc.).
> Container/image names now follow `docker-compose.yml`:
> `monitoring-web`, `monitoring-worker`, caddy 2-alpine.

## 2. Container Topology & Network Isolation

All container communication occurs over a private internal bridge network (`gate-net`). **Only Caddy binds ports 80 and 443 to the host.**

```
INTERNET / CAMPUS CLIENTS (Port 80 / 443)
                 │
                 ▼
     ┌───────────────────────┐
     │      gate_caddy       │ (Caddy 2: Auto-TLS, Reverse Proxy, SSE)
     └───────────┬───────────┘
                 │ (Internal gate-net)
     ┌───────────┴───────────┐
     │                       │
     ▼                       ▼
┌──────────────┐      ┌──────────────┐
│   gate_web   │      │ gate_worker  │ (Background node-cron jobs)
│   (Next.js)  │      └──────┬───────┘
└──────┬───────┘             │
       │                     │
       ├─────────────────────┤
       │                     │
       ▼                     ▼
┌──────────────┐      ┌──────────────┐
│gate_postgres │      │  gate_redis  │ (Cache & Distributed Rate Limit)
│(Postgres 17) │      └──────────────┘
└──────────────┘
```

### 2.1 Rust coexistence core (2026-12)

`gate_web`'s three-target mode switch (`mock` / `integration` / `production`)
can point individual routes at the Rust core (`rust/` cargo workspace —
gate-domain / gate-rbac / gate-application / gate-infrastructure / gate-events /
gate-interfaces / gate-ai). The Rust side reproduces the frozen 10-step
middleware chain of `withApiChain` (see `rust/contracts/SECURITY_CHAIN.md`)
and reads the same `gate_monitor` Postgres, so the frontend is unchanged.
Auxiliary sidecars: `services/presence-gateway` (Rust presence adapters —
ZKTeco + generic HTTP) and `autopilot/` crates. Both run on `gate-net` and
share the same Postgres/Redis; they never replace production services until
per-route contract tests pass (migration compatibility rule 19).

### 2.2 Host power / RTC policy (2026-12)

The host runs 24/7. The legacy scheduled-poweroff automations
(`daily-poweroff.{service,timer}`, `daily-rtc-wake.{service,timer}`,
`/usr/local/bin/rtc-wake-5am.sh`) were **removed**: both units are
uninstalled and inert, the RTC wake alarm is cleared
(`/sys/class/rtc/rtc0/wakealarm` empty), and `rtcwake` is in `noalrm` mode —
so no timer can shut the appliance down on its own.

```
                    ┌─────────────────────────────────┐
   Caddy ────────►  │  gate_web (Next.js, 3-target    │
                    │  mode switch per route)         │
                    └─────┬─────────────────┬─────────┘
                          │ production      │ integration
                          ▼                 ▼
                    gate_worker/PG      Rust gate-* crates
                                         + presence-gateway
                                         (Axum, reads same PG/Redis)
```

## 3. Component Breakdown

| Service | Container Name | Image | Function | Internal Port |
|---|---|---|---|---|
| **Caddy** | `gate_caddy` | `caddy:2-alpine` | TLS termination, reverse proxy, SSE buffering disable | 80, 443 (Host) |
| **Web** | `gate_web` | `monitoring-web:latest` | Next.js 16 standalone SSR and API engine (467 pages, 798 API routes) | 3000 |
| **Worker** | `gate_worker` | `monitoring-worker:latest` | Scheduled cron jobs (backfill, pass cleanup, `backup-maintenance` 30m, S3 offsite) | N/A |
| **Postgres** | `gate_postgres` | `supabase/postgres:17.6.1.136` | Primary transactional relational database (`gate_monitor`) | 5432 (Internal) |
| **Redis** | `gate_redis` | `redis:7-alpine` | In-memory cache, Lua EVALSHA distributed rate limiting | 6379 (Internal) |
| **LLM Proxy** | `gate_llm_proxy` | `node:20-alpine` | Local Ollama bridge (`100.122.7.62:11434`, OpenAI-compatible `/v1`) for M1/M3 model runtime | Internal |
| **Prometheus** | `gate_prometheus` | `prom/prometheus:v3.1.0` | App & container metrics scraping | 9090 (Internal) |
| **Alertmanager** | `gate_alertmanager` | `prom/alertmanager:v0.28.1` | Alert routing & Telegram webhook dispatch | 9093 (Internal) |
| **cAdvisor** | `gate_cadvisor` | `gcr.io/cadvisor/cadvisor:v0.51.0` | Container CPU/memory/network metrics | 8080 (Internal) |
| **Cloudflared** | `gate_cloudflared` | `cloudflare/cloudflared` | Cloudflare Tunnel ingress (`cloudflared/config.yml`) | N/A |
| **Falco** | `gate_falco` | `falcosecurity/falco-no-driver:0.41.0` | Runtime container security monitoring | N/A |
| **Node Exporter** | `gate_node_exporter` | `prom/node-exporter:v1.8.2` | Host OS/hardware metrics for Prometheus | 9100 (Internal) |
| **Migrate** | `gate_migrate` | `monitoring-web:latest` | One-shot DB migration runner (`scripts/migrate.ts`) | N/A |

> **Host Observability Stack (`/opt/server-monitoring`):** `mon_grafana` (`11.5.1`), `mon_loki` (`3.4.1`), `mon_alloy` (`v1.7.1`), `mon_prometheus` (`v3.1.0`), `mon_postgres_exporter` (`v0.17.1` with `--disable-settings-metrics`), `mon_node_exporter` (`v1.8.2`), `mon_cadvisor` (`v0.51.0`).

## 4. Host Directory Layout (`/opt/monitoring`)

```
/opt/monitoring/
├── compose/
│   ├── docker-compose.yml
│   ├── Caddyfile
│   └── database/
├── config/
├── env/
│   └── production.env       # chmod 600 (Restricted to root)
├── backups/
│   ├── daily/               # Retention: 30 days
│   └── weekly/
├── logs/
│   └── caddy/
├── scripts/                 # Operational CLI utilities
└── releases/
```

# UniversityOS Infrastructure Inventory — Capacity Lab

**Assessed:** 2026-12-25  
**Environment classification:** TEST / MOCK (NEXT_PUBLIC_APP_MODE=mock, AUTH_MODE=live)  
**Safe for load testing:** Yes — non-production mock data, no real notifications/attendance writes per safety policy  
**Git:** branch `guardian-overhaul`, commit `b5786d2de`, working tree clean  
**Server hostname:** cejtest (per mission baseline)

## Hardware
| Item | Value |
|------|-------|
| CPU model | 12th Gen Intel Core i7-12700 |
| Logical CPUs | 20 (12 cores, 2 threads/core) |
| CPU max freq | 4900 MHz |
| RAM | 15.3 GiB |
| Swap | 15.7 GiB (3.9 GiB used) |
| Root disk | NVMe 953.9 GB (ABSNE271024KP), 724 GB fs, 165 GB used (24%), 523 GB avail |
| Secondary disk | 1.8 TB WDC (sda) |
| Network | wlp0s20f3 192.168.1.36/24; tailscale0 100.122.7.62/32; several docker bridges |
| Virtualization | none (bare metal, PID 1 = /init.scope) |

## Docker containers (21 running)
| Container | Status | Ports | CPU% | Mem | MemLimit |
|-----------|--------|-------|------|-----|----------|
| gate_web | Up (healthy) | 3000/tcp | 0.00% | 145.4 MiB | 512 MiB |
| gate_worker | Up (healthy) | - | 0.00% | 24.1 MiB | 512 MiB |
| gate_postgres | Up (healthy) | 127.0.0.1:5432->5432 | 0.12% | 95.6 MiB | 2 GiB |
| gate_redis | Up (healthy) | 127.0.0.1:6379->6379 | 0.29% | 7.3 MiB | 512 MiB |
| gate_caddy | Up (healthy) | 127.0.0.1:80->80, :443->443 | 0.00% | 21.3 MiB | 128 MiB |
| gate_keycloak | Up | 8443, 9000, 127.0.0.1:8081->8080 | 0.23% | 156.5 MiB | 15.3 GiB |
| gate_keycloak_postgres | Up (healthy) | 127.0.0.1:5433->5432 | 0.00% | 11.1 MiB | 15.3 GiB |
| gate_alertmanager | Up (healthy) | 127.0.0.1:9093->9093 | 0.08% | 29.6 MiB | 128 MiB |
| gate_llm_proxy | Up (healthy) | 127.0.0.1:8080->8080 | 0.00% | 8.7 MiB | 256 MiB |
| gate_autopilot | Up | 127.0.0.1:8401->8401 | 0.00% | 2.2 MiB | 256 MiB |
| gate_prometheus | Up (healthy) | 127.0.0.1:9090->9090 | 0.00% | 219.5 MiB | 512 MiB |
| gate_cadvisor | Up (healthy) | 8080/tcp | 1.78% | 112.9 MiB | 256 MiB |
| gate_node_exporter | Up | 9100/tcp | 0.00% | 14.6 MiB | 64 MiB |
| cloudflare-ddns | Up | - | 0.00% | 21.0 MiB | 15.3 GiB |
| mon_alloy | Up | - | 0.41% | 108 MiB | 15.3 GiB |
| mon_grafana | Up | 100.122.7.62:3001->3000 | 0.84% | 143.6 MiB | 15.3 GiB |
| mon_node_exporter | Up | 9100/tcp | 0.00% | 9.9 MiB | 15.3 GiB |
| mon_cadvisor | Up (healthy) | 8080/tcp | 2.77% | 76.3 MiB | 15.3 GiB |
| mon_postgres_exporter | Up | 9187/tcp | 0.00% | 27.8 MiB | 15.3 GiB |
| mon_prometheus | Up | 9090/tcp | 0.00% | 90.6 MiB | 15.3 GiB |
| mon_redis_exporter | Up | 9121/tcp | 0.02% | 16.2 MiB | 15.3 GiB |
| mon_loki | Up | 3100/tcp | 0.45% | 285.8 MiB | 15.3 GiB |
| mon_webhook_sidecar | Up | 8090/tcp | 0.00% | 2.1 MiB | 15.3 GiB |

Networks: compose_gate-net, compose_llm-net, compose_monitoring-net, monitoring_gate-net, server-monitoring_mon-net, cloudflare-ddns_default, bridge, host, none.

## Databases
- PostgreSQL 17.x, max_connections=200, active=1/total=22, db=gate_monitor, user=postgres (password auth from inside container works)
- Redis 7.4.12 standalone, maxclients=10000, connected_clients=1, used_memory=1.13M, no maxmemory set, persistence RDB enabled
- Keycloak + keycloak_postgres (port 5433)

## Application
- Reverse proxy: Caddy (caddy:2-alpine) on :80/:443, strips `x-middleware-subrequest`, CSP from Next.js middleware
- Next.js app (`gate_web`) on container port 3000; reachable via Caddy :80 (HTTP 200, ~40ms) and direct :3000
- `/api/health` = 200 (~9ms), `/api/status` = 200 (~31ms)
- AUTH_MODE=live, NEXT_PUBLIC_APP_MODE=mock
- Worker: `gate_worker` (advisory-lock-based jobs, ~36 historically)
- LLM proxy: `gate_llm_proxy` (ollama:11434 on host 172.21.0.1:11434)

## Monitoring
- Prometheus (gate_prometheus :9090, mon_prometheus :9090)
- Grafana (mon_grafana :3001 via tailscale)
- Loki (:3100), Alertmanager (:9093), cAdvisor (:8080), node_exporter (:9100), Alloy

## Load-test tooling available
- k6, pgbench, python3, node, npm, curl
- redis-cli NOT installed (use python sockets)
- Storage: 523 GB available on /

# Resource Measurements Baseline

Measured: 2026-11-28 (IST)

## 1. Host Memory & CPU

- **Total RAM**: 15,667 MiB
- **Used RAM**: 10,729 MiB
- **Available RAM**: 4,938 MiB
- **Swap**: 16,052 MiB total, 4,516 MiB used, 11,536 MiB free
- **CPU**: 12th Gen Intel Core i7-12700 (12 cores / 20 threads)
- **Disk (`/`)**: 531 GiB available

## 2. Existing Container Baseline (`docker stats --no-stream`)

| Container | CPU % | Mem Usage | Mem Limit |
|---|---|---|---|
| `gate_web` | 0.00% | 119.9 MiB | 1 GiB |
| `gate_worker` | 3.79% | 20.76 MiB | 512 MiB |
| `gate_postgres` | 6.18% | 56.58 MiB | 2 GiB |
| `gate_prometheus` | 0.19% | 212.5 MiB | 512 MiB |
| `gate_redis` | 0.31% | 3.34 MiB | 512 MiB |
| `gate_alertmanager` | 0.08% | 15.74 MiB | 128 MiB |
| `gate_llm_proxy` | 0.00% | 1.56 MiB | 256 MiB |
| `gate_cadvisor` | 1.44% | 128.4 MiB | 256 MiB |
| `gate_caddy` | 0.00% | 17.46 MiB | 15.3 GiB |
| `mon_alloy` | 0.45% | 71.18 MiB | 15.3 GiB |
| `mon_prometheus` | 0.03% | 77.66 MiB | 15.3 GiB |
| `mon_postgres_exporter` | 0.00% | 39.72 MiB | 15.3 GiB |
| `mon_loki` | 0.34% | 138.1 MiB | 15.3 GiB |
| `mon_grafana` | 0.70% | 74.7 MiB | 15.3 GiB |
| `mon_cadvisor` | 1.34% | 85.92 MiB | 15.3 GiB |
| `mon_node_exporter` | 0.00% | 17.67 MiB | 15.3 GiB |
| `mon_redis_exporter` | 0.00% | 19.2 MiB | 15.3 GiB |
| `cloudflare-ddns` | 0.00% | 11.46 MiB | 15.3 GiB |

**Total Docker baseline**: ~1,112 MiB (~1.09 GiB) across 18 containers.
**Ollama service**: 12.6 MiB idle (systemd cap: `MemoryHigh=2.6G`, `MemoryMax=3G`).

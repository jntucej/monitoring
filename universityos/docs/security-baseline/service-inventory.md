# S0 — Service & Health Inventory (verified 2026-12-15)

| Service | Endpoint | Verified state |
|---|---|---|
| gate_web | 127.0.0.1:80/api/health | UP {"status":"healthy"} |
| gate_autopilot | 127.0.0.1:8401/health | UP v0.1.0 |
| gate_keycloak | 127.0.0.1:8081 | UP (admin API 401 to unauth) |
| gate_postgres / gate_redis | 127.0.0.1:5432 / 6379 | UP (healthy) |
| gate_llm_proxy | 127.0.0.1:8080 | UP but target was stale (20128) — config fixed to Ollama, container not yet restarted |
| Ollama | 0.0.0.0:11434 (rebound 2026-12-15, was 192.168.1.146-only) | UP; qwen2.5:3b chat verified PONG |
| grafana | 100.122.7.62:3001 (tailnet) | UP |
| prometheus / alertmanager | 127.0.0.1:9090 / 9093 | UP |
| gate_falco | compose container | present (runtime security rules) |

Note: Ollama rebind to 0.0.0.0 was a running-infrastructure change already made; UFW still restricts
sources to 172.16.0.0/12 and tailscale0, so exposure is bounded. Documented here for the record.

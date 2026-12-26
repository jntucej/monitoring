# S0 — Network Boundaries
- UFW default: deny incoming / allow outgoing / deny routed.
- 11434/tcp ALLOW from 172.16.0.0/12 (Docker bridges) — Ollama now reachable from gate containers.
- tailscale0: allow anywhere (3001 grafana, 3002 dev HMR, 22 ssh).
- Published container ports are loopback-only (127.0.0.1:...) except grafana on 100.122.7.62:3001 (tailnet).
- cloudflared tunnels: monitor.ucej.in / omniroute.ucej.in (latter decommissioned 2026-12-15 in config; tunnel state on host to be verified).

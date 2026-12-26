# Environment Discovery Report

Generated: 2026-11-28 (IST)
Host: `cejtest` (`Linux 6.12.113+deb13-amd64`, Debian 13 trixie, `x86_64`)

## 1. Observed Facts & Sources

| Category | Observation | Source |
|---|---|---|
| OS & Kernel | Debian 13 (trixie), Linux `6.12.113+deb13-amd64` | `uname -a` |
| CPU | 12th Gen Intel(R) Core(TM) i7-12700 (12 cores, 20 threads) | `lscpu` |
| RAM | 15,667 MiB total (~15.3 GiB); 10,729 MiB used; 4,938 MiB available; 16,052 MiB swap (4,516 MiB used) | `free -m` |
| Disk | `/` NVMe 724G total, 156G used, 531G avail (23%); `/mnt/external-logs` 1.9T total, 1.9T avail | `df -h` |
| Python | System Python 3.13.5 (`/usr/bin/python3`); `uv` 0.5.9 (`/root/.local/bin/uv`) | `python3 --version`, `uv --version` |
| Node.js | Node `v24.22.1`, npm `11.19.1` | `node --version`, `npm --version` |
| Rust | Not installed yet; `rustc` 1.85.1 and `cargo` 1.85.1 available in Debian `trixie/main` | `apt-cache policy rustc cargo` |
| Git | `/usr/bin/git` | `which git` |
| Docker | `/usr/bin/docker`; 18 running containers (`gate_*`, `mon_*`, `cloudflare-ddns`) | `docker ps` |
| Local AI (Ollama) | `ollama.service` active on `192.168.1.146:11434` with systemd memory cap (`high: 2.6G, max: 3G`); 5 GGUF models installed | `systemctl status ollama`, `curl http://192.168.1.146:11434/api/tags` |
| Active Concurrent Work | Another agent is actively building in `/root/monitoring` (`npx next build`) | `ps aux` |

## 2. Existing Reusable Components

- **Ollama (`192.168.1.146:11434`)**: Already running with 5 quantized local models (`gemma3:270m`, `qwen3:0.6b`, `deepseek-r1:1.5b`, `qwen3:1.7b`, `qwen2.5:3b`) and a 3 GB systemd memory cap.
- **Monitoring Stack (`mon_prometheus`, `mon_grafana`, `mon_loki`, `mon_alloy`, `mon_cadvisor`)**: Existing observability stack on Tailscale `100.122.7.62:3001`.
- **Gate Monitor (`gate_web`, `gate_postgres`, `gate_redis`, `gate_caddy`)**: Existing institutional system to integrate with via read-only APIs in Phase 6.

## 3. Existing Incompatible / Off-Limits Components

- `/root/monitoring` and `/opt/monitoring/compose`: Production Gate Monitor dev/prod checkouts. Another agent is actively working in `/root/monitoring`. **Strictly off-limits** — zero modifications, zero restarts, zero schema changes.
- `/opt/ai-platform`: Existing session manager SQLite service; left untouched.

## 4. Missing Dependencies & Risks

- **Missing**: `rustc` and `cargo` (needed for Phase 1 Rust Memory Engine; installable via `apt-get install -y rustc cargo`).
- **Risk 1 (Memory Pressure)**: Although physical RAM is 15.3 GiB, ~10.7 GiB is already used by Gate Monitor, monitoring stack, LSPs, and concurrent builds, leaving ~4.9 GiB available. Loading large models (>2 GB) or running parallel builds could trigger swap thrashing.
- **Risk 2 (Concurrent Agent)**: Another agent is running `npx next build` in `/root/monitoring`. UniversityOS must remain 100% isolated in `/root/universityos`.

## 5. Recommended Implementation Adjustments

1. Isolate all UniversityOS code, venv (`.venv`), tests, and state in `/root/universityos`.
2. Enforce single-model-at-a-time inference with `keep_alive: 0` during benchmarking and strict concurrency=1 in the Model Gateway.
3. Use SQLite/in-memory test doubles for isolated unit/contract tests and dedicated isolated PostgreSQL/Redis containers (or schemas) only when integration tests run, never touching `gate_postgres` or `gate_redis` production data.

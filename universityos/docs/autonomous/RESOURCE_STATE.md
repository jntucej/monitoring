# RESOURCE_STATE

## Measured baseline (host + existing stack)
- **Timestamp**: 2026-11-28 (IST)
- **Host**: Debian 13, i7-12700 (20 threads), 15.3 GiB physical RAM
- **RAM Available at measurement**: 4,938 MiB / 15,667 MiB
- **Swap Used**: 4,516 MiB / 16,052 MiB
- **Disk Available (`/`)**: 531 GiB
- **Ollama Memory Cap**: 2.6 GiB high / 3.0 GiB max (cgroup)
- **Existing Docker (Gate Monitor + monitoring, 18 containers)**: ~1.1 GiB — untouched

## Per-component budgets (planned; measure after deploy)
| Component | Budget | Notes |
|---|---|---|
| Rust memory service | 30–100 MiB | Library + CLI; release binary builds clean |
| AUTOPILOT API | 100–250 MiB | In-memory task store for now |
| Worker | 100–300 MiB | 1–2 concurrent initially |
| Web API (FastAPI) | 150–350 MiB | Served by Caddy later |
| Ollama (qwen2.5:3b) | ~1.5–2 GB when loaded | One model, concurrency = 1 |
| Redis (universityos ns) | 50–150 MiB | Separate ACL + key namespace |
| PostgreSQL (universityos DB) | per workload | Separate DB + credentials |

## Invariants (enforced)
- UniversityOS runs in a **separate Compose project** — no shared containers with Gate Monitor.
- No public PostgreSQL/Redis ports; outbound-initiated connectivity only.
- Under memory pressure: stop optional inference, preserve critical app, bound queues, backpressure, no uncontrolled retries, no multiple model instances, never restart unrelated services.
- **No deployment has occurred yet** — new-component numbers are budgets to measure once the isolated Compose project is brought up.

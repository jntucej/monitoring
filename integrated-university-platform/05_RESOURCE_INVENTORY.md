# 05 — Resource Inventory

**Status:** Figures below are from the **frozen 2026-11-28 server-baseline doc**
(`docs/architecture/resource-budget.md` in UniversityOS). A **fresh live measurement was NOT
captured** in this Stage 0 run because the gate server (`100.124.223.58`, user `ucej`) was
unreachable (SSH timed out). Treat all numbers as *planning baseline, to be re-measured in Stage 1*.
No measurement was fabricated.

## A. Host baseline (measured 2026-11-28, per doc)
- Debian 13; Intel i7-12700 (12 cores / 20 threads); 15.3 GiB RAM; ~4.9 GiB available under normal
  Gate Monitor load; 16 GiB swap.
- Ollama systemd cap: MemoryHigh=2.6G / MemoryMax=3.0G.
- Gate Monitor + monitoring containers: ~1.1 GiB baseline.

## B. Configured limits (from Gate Monitor `docker-compose.yml` + docs)
| Service | mem_limit |
|---|---|
| postgres | `${POSTGRES_MEM_LIMIT:-2g}` |
| redis / web / worker | `${CORE_MEM_LIMIT:-512m}` |
| prometheus | 512m |
| llm-proxy | 256m |
| cadvisor | 256m |

## C. UniversityOS target footprint (frozen budget, new components)
| Component | Target resident |
|---|---|
| Rust memory engine | 30–100 MB |
| Rust policy engine | 30–80 MB |
| AUTOPILOT API (Python) | 100–250 MB |
| Agent worker (Python) | 100–300 MB |
| Web (Next.js) | 150–350 MB |
| Ollama model qwen2.5:3b | ≤ 2 GB (single, concurrency 1) |
| Redis incremental | 50–150 MB |
| **Total new (excl. shared Postgres/Gate/OS)** | **< 3 GB** |

## D. Integration overhead estimate
- Shared Postgres **instance** with a new `universityos` DB: marginal memory (shared buffer pool
  already sized for 2G); connection budget must be checked against `max_connections`.
- Shared Redis ACL namespace: negligible.
- No new broker, no second Ollama, no Kubernetes.
- Dominant cost = Ollama model (≤2G) which **already exists** and is the tightest line.

## Key tables to re-measure in Stage 1 (read-only)
`docker stats` per container; `pg_stat_database` per-DB + `pg_settings.max_connections`;
`redis-cli info memory`; `ollama ps` (loaded models + VRAM); `ss -ltnp`; UFW bind of Ollama;
systemd memory ceilings; per-agent/worker concurrency.

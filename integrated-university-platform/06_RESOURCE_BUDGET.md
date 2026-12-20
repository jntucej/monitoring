# 06 — Resource Budget (three operating profiles, PROPOSED)

Constraint: ~4.9 GiB free RAM under normal Gate load; Ollama capped 2.6/3.0G; new services < 3 GiB.
Shared-host / shared-Postgres / single-Ollama is the smallest viable target. All values are
planning targets, **not applied**; verify with live numbers in Stage 1.

## 1. Minimum-resource profile
- Ollama: qwen2.5:3b, concurrency 1, `keep_alive` short, systemd MemoryMax=2.0G (tighter).
- UniversityOS: policy 60MB, memory 60MB, autopilot 150MB, worker 150MB, web 200MB → ~0.6 GiB.
- Postgres: no new shared buffers growth; new `universityos` DB adds minimal.
- Redis: +50MB namespace.
- **Total new ≈ < 0.8 GiB.** Fits with large headroom. Model is the fixed ~2G cost.

## 2. Recommended normal profile
- Ollama: 2.6G/3.0G cap retained.
- UniversityOS: policy 80MB, memory 100MB, autopilot 250MB, worker 300MB, web 350MB → ~1.1 GiB.
- Worker concurrency = 2 (bounded). Model concurrency = 1.
- Postgres connection budget: reserve ≤ 50 dedicated conns for UniversityOS (within `max_connections`).
- **Total new ≈ 1.3–1.5 GiB including model.** Comfortable within 4.9 GiB headroom.

## 3. Higher-load profile
- Sustained event volume + model calls: add +150MB (queues/backlog buffer) and +1 Postgres conn pool.
- **Total new ≈ 1.7–2.0 GiB.** Ollama is still the ceiling; do NOT add a second model instance.

## Per-service budgets (recommended)
| Service | CPU | Mem | Concurrency | Notes |
|---|---|---|---|---|
| Rust policy | 0.5C | 80 MB | — | Deterministic, hot path |
| Rust memory | 0.5C | 100 MB | — | Retrieval/assembly |
| AUTOPILOT API | 0.5C | 250 MB | 1 task loop | Bounded |
| Worker | 1C | 300 MB | 2 | Agent execution |
| Web/CEJ | 1C | 350 MB | — | |
| Ollama qwen2.5:3b | 2C | ≤2.0G | 1 | Capped by systemd |
| Redis | — | +50–150 MB | — | Namespace only |
| Postgres (shared) | within existing | shared | conn ≤ 50 new | No 2nd server |

## Backpressure & degradation (frozen behavior, keep)
- Memory pressure → stop optional inference first; deterministic policy/task/retrieval/audit continue.
- Bounded queues; producers apply backpressure; retries exponential with explicit budget.
- Model unavailable → `MODEL_UNAVAILABLE`; workflows pause or run deterministic paths, no crash.
- Never load two model instances; never restart unrelated services.

## Capacity warning thresholds (set in mon_*)
- Host RAM free < 1 GiB → alert. Ollama resident > 2.2G → alert.
- Postgres conns used > 80% of `max_connections` → alert.
- Event outbox lag > 5 min or DLQ non-empty → alert.
- Gate Monitor p95 latency regression vs baseline → alert (isolation check).

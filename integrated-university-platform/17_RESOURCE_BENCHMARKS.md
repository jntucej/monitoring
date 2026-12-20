# 17 — Resource Benchmarks

**No fresh benchmarks were run in Stage 0** (read-only; server unreachable). This file states what
to measure and the planning baselines to compare against. Do not treat baselines as current.

## Planning baselines (from frozen `docs/architecture/resource-budget.md`, 2026-11-28)
- Host: i7-12700 (12C/20T), 15.3 GiB RAM, ~4.9 GiB free under normal Gate load, 16 GiB swap.
- Ollama cap 2.6G/3.0G; Gate + monitoring baseline ~1.1 GiB; UniversityOS target < 3 GiB new.
- Per-component targets in `06_RESOURCE_BUDGET.md`.

## Model benchmark (reference, to re-run if model choice changes)
`docs/implementation/model-benchmark.md` + `model-capability-report.json` (frozen; qwen2.5:3b,
concurrency 1). Re-measure only if the model or runtime changes.

## Benchmarks to capture in Stages 1 & 7 (read-only where possible)
| Metric | Command / source | Compare to |
|---|---|---|
| Per-container CPU/RAM | `docker stats --no-stream` | 06 budgets |
| Postgres per-DB size + conns | `pg_stat_database`, `pg_settings.max_connections` | shared-instance headroom |
| Redis memory | `redis-cli info memory` | +50–150MB namespace |
| Ollama loaded models / VRAM | `ollama ps` | single-model, ≤2G |
| UniversityOS service resident | ps/cgroup per new service | 06 per-service |
| Event outbox lag + DLQ depth | outbox table counts / bus metrics | backpressure thresholds |
| Model inference p50/p95 latency + concurrency 1 | model-gateway metrics | no 2nd instance |
| Host RAM free floor | `free -h` under load | >1 GiB alert |
| Gate Monitor p95 latency | before/after UniversityOS enabled | isolation unchanged |

## Reporting rule
Record measured value, timestamp, and the limit it is compared against. Flag any breach against the
capacity thresholds in `06`. Never claim production readiness from unit tests alone.

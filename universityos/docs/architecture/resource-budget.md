# UniversityOS — Resource Budget

Version: 1.0 (frozen) · Planning limits, not guarantees — actual consumption must be measured and recorded in `docs/implementation/resource-measurements.md` before each layer is enabled.

## Server Baseline (measured 2026-11-28)

- Debian 13, i7-12700 (12 cores / 20 threads), 15.3 GiB RAM, ~4.9 GiB available under normal Gate Monitor load, 16 GiB swap.
- Ollama systemd cap: 2.6 GiB high / 3.0 GiB max.
- Gate Monitor + monitoring containers: ~1.1 GiB baseline.

## Component Budgets (new UniversityOS footprint)

| Component | Target Resident | Notes |
|---|---|---|
| Rust memory engine | 30–100 MB | context assembly, token budgeting |
| Rust policy engine | 30–80 MB | deterministic checks |
| AUTOPILOT API (Python) | 100–250 MB | task/agent orchestration |
| Agent worker (Python) | 100–300 MB | shared worker, concurrency 1–2 |
| Web (Next.js) | 150–350 MB | |
| Model (qwen2.5:3b Q4_K_M) | ≤ 2 GB | single model, concurrency = 1, `keep_alive` bounded |
| Redis incremental | 50–150 MB | working state + queue |
| PostgreSQL incremental | schema/DB only; shared instance sizing to be measured | |
| **Total new** | **Aim < 3 GB** | excludes shared Postgres, Gate Monitor, OS |

## Overload Behavior (Graceful Degradation)

1. Memory pressure → stop optional inference first; deterministic functionality (policy, task state, retrieval, audit) continues.
2. Queue growth is bounded; producers apply backpressure; retries use exponential backoff with an explicit budget.
3. Never load multiple model instances. Never restart unrelated services.
4. Model unavailable → gateway returns explicit `MODEL_UNAVAILABLE`; workflows pause or execute deterministic paths; they do not crash.
5. If the server cannot support a component, the blocker is documented and an alternative execution mode (e.g., off-server inference) is specified instead of silently degrading reliability.

## Enforcement

Configurable limits per service (`mem_limit`, `cpus` in Compose; worker concurrency flag; model concurrency flag). Measured before optimizing; no unbounded background loops.

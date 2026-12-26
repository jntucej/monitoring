# ADR-002: Local Model Strategy

- **Status**: Frozen (accepted 2026-11-28)
- **Decision**: Local-first inference. One tiny quantized local model at a time, CPU-only, concurrency = 1. No external model fallback.
- **Benchmark result (2026-11-28)**: `qwen2.5:3b` (Q4_K_M, 1.93 GB) is the selected runtime model — 8/8 evaluation tasks, 100% structured-output validity, ~15 tok/s CPU, ~564 ms TTFT. `gemma3:270m` is the fast fallback for low-latency classification only. Evidence: `docs/implementation/model-benchmark.md` + `model-capability-report.json`.
- **Consequences**:
  - Level 0 (deterministic code) handles permissions, calculations, task state — no model needed.
  - Level 1 (selected tiny model) handles classification, extraction, short summaries, query rewriting.
  - Level 2 (external reasoning) only when explicitly authorized; confidential institutional data never leaves the institution without authorization.
  - Model unavailability is a first-class state: gateway returns `MODEL_UNAVAILABLE` deterministically; platform continues without inference.
- **Alternatives considered**: External-only models (rejected — resource policy and data ownership); multiple local models per agent (rejected — memory budget, 8 GB-class server).

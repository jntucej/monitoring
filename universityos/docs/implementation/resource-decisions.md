# Resource Decisions

Based on `resource-measurements.md`:

1. **Available Headroom**: ~4.9 GiB RAM available on host; Ollama is capped at 2.6 GiB high / 3.0 GiB max.
2. **Model Inference Budget**: Maximum 1 model loaded at a time, concurrency = 1, model file size <= 2.0 GB (`qwen3:1.7b` at 1.36 GB or `qwen2.5:3b` at 1.93 GB or `qwen3:0.6b` at 522 MB).
3. **Service Budgets**:
   - Rust Memory Engine: 30–100 MiB
   - Rust Policy Engine: 30–80 MiB
   - AUTOPILOT Core (Python): 100–250 MiB
   - Worker (Python): 100–300 MiB
   - Web App (Next.js): 150–350 MiB
4. **Graceful Degradation**:
   - Under memory pressure or model timeout, Model Gateway returns explicit `MODEL_UNAVAILABLE` state.
   - Deterministic Level 0 workflows (policy checks, task state transitions, memory retrieval, audit logging) continue operating without LLM inference.
   - Queue growth bounded; retries capped with exponential backoff.
5. **Gate Monitor Protection**:
   - Zero shared containers, zero shared Compose projects, zero restarts of `gate_*` or `mon_*`.

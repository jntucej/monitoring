# Resource Measurements & Decisions

- **Total System RAM**: 16.00 GB
- **Free System RAM**: 0.99 GB
- **CPU Cores**: 12

## Resource Allocation Limits for UniversityOS
- **Rust Memory & Policy Engines**: ~50 MB each (zero-cost abstractions, minimal overhead)
- **Platform API (Next.js)**: ~200-350 MB
- **AUTOPILOT Worker**: ~200 MB
- **Model Gateway**: 1 concurrent request, capped context window (2048 tokens)
- **PostgreSQL / Redis**: Existing shared instance, bounded connection pool.

## Decisions
- Concurrency capped at 1 for model inference to prevent memory thrashing.
- Background workers use `FOR UPDATE SKIP LOCKED` to prevent race conditions.

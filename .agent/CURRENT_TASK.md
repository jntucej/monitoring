# Gate Monitor — Current Task

UNIT: U5 — COMPLETE
EVIDENCE: 65 tests; cargo build/clippy/fmt clean; git diff additive rust/ only.
  Domain: visitor lifecycle + occupancy + lockdown state machine (real schema
  + authority model from src/lib/lockdown-rules.ts). App: lockdown use-case +
  audit/events. Interfaces: /api/visitor/* + /api/occupancy contract tests.
  Finding: axum query caps at u64 (no u128) -> boundary u64, domain u128.

## Next safe units (offline)
U6 — events + real-time delivery: typed event bus + SSE scaffolding; publish
  DomainEvent kinds. No DB needed.
U5.1 — SQLx-backed visitor/occupancy/lockdown sources (needs dev DB approval).

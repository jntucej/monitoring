# Gate Monitor — Current Task

UNIT: U6 — COMPLETE
EVIDENCE: 71 tests; cargo build/clippy/fmt clean; git diff additive rust/ only.
  gate-events: ring buffer (monotonic ids, capacity-trim, replay-since), broadcast
  bus, sse_wire matching sse-ring-buffer.ts. SSE endpoint /api/occupancy/stream
  (replay + heartbeats). Offline.

## Next safe offline unit
U7 — AI gateway: Rust owns orchestration/policy/validation/persistence; Mojo
  limited to compute. Build the untrusted-model boundary (context builder ->
  policy -> structured action -> validator -> authz -> execution -> audit) with
  a stub model client so it is offline-testable. No production model calls.

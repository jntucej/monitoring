# Gate Monitor — Current Task

UNIT: U13 — COMPLETE
EVIDENCE: 153 tests; cargo build/clippy/fmt clean; git diff additive rust/ only.
  Cross-domain: device->attendance->occupancy flow, unknown-subject fails
  closed, model actions cannot bypass authz, notification broadcast boundary,
  lockdown expiry recovery, quiet-hours suppression, shared id/event/action
  contracts.

## Remaining offline-safe units
- Audit/reporting domain: append-only audit ledger + report aggregation.
- Background-job scheduling model: worker loop state machine + idempotent jobs
  (mirrors worker/ops-agent.mjs SRE loop, no live restart).
Each: pure domain + use-case + tests, in-memory.

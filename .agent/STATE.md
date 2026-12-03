# Gate Monitor — Migration State (recovery point)

CURRENT PHASE: U13 COMPLETE — cross-domain integration
CURRENT UNIT: U13 -> next offline units: audit/reporting + background-job model
STATUS: COMPLETE
LAST SUCCESSFUL CHECKPOINT: U13 — gate-domain::ids (UserId/GateId), integration
  tests (device->attendance->occupancy flow, model boundary, notification
  broadcast authz, lockdown expiry recovery). 153 tests pass; build/clippy/
  fmt clean; offline.
CURRENT BLOCKER: none offline. Approval-gated remaining (DB/creds/deploy):
  - U4.1/U5.1/U8.1/U9.1 SQLx/Redis-backed sources (dev DB + Redis URL)
  - U7.1 real ModelClient + quotas (OmniRoute endpoint + creds)
  - U12.1 real push/SMS/email adapters (external providers)
  - U9-Caddy / deployment / production cutover (rule 9)
NEXT ACTION: offline-safe: audit/reporting domain (append-only audit ledger,
  report aggregation) + background-job scheduling model (worker loop
  state machine, idempotent jobs). Pure Rust, in-memory.
## ACTIVE FILES
- rust/Cargo.toml (workspace)
- rust/crates/gate-{domain,rbac,application,infrastructure,interfaces}/
- rust/contracts/SECURITY_CHAIN.md (the frozen coexistence contract)
- .agent/* (recovery point)

## ACTIVE SERVICES (do NOT touch — production safety)
- gate_postgres / gate_redis / gate_web / gate_worker / gate_caddy /
  gate_llm_proxy / gate_prometheus / gate_alertmanager / cadvisor /
  node_exporter / falco / cloudflared / Grafana-Loki-Alloy

## LAST TEST RESULT
- cargo build: OK (all 5 crates + bin)
- cargo fmt --check: OK
- cargo clippy --all-targets: 0 warnings
- cargo test: 13 passed, 0 failed
- npm run typecheck: clean (green baseline, no regression)

## LAST COMMIT
- <pending: "gate: bootstrap .agent migration state + rust workspace (U0)">

## NOTES
- Rust core is a NEW modular crate coexisting with Next.js behind Caddy.
- The existing src/app/api/* (957 routes) is unchanged; React keeps the same contract.
- RBAC is SERVER-AUTHORITATIVE in Rust (gate-rbac). Frontend RBAC advisory only.
- Mojo/MAX deferred until the Rust AI gateway is benchmark-justified (rule 14/20).

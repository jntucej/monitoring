# Gate Monitor — Migration State (recovery point)

CURRENT PHASE: U8 COMPLETE — device adapters + lifecycle + security guards
CURRENT UNIT: U8 -> next: remaining offline units, then DB/model-gated units
STATUS: COMPLETE
LAST SUCCESSFUL CHECKPOINT: U8 — gate-domain::device (EventGuard dedup/replay/
  malformed, DeviceHealth lifecycle), gate-application::device (ingest + mapper),
  gate-interfaces::device (POST /api/gate/device-push contract). 90 tests pass;
  build/clippy/fmt clean; offline.
CURRENT BLOCKER: none offline. Approval-gated remaining:
  - U4.1/U5.1/U8.1 SQLx/Redis-backed sources (need dev DB + Redis URL)
  - U7.1 real ModelClient + quotas/timeouts (need OmniRoute endpoint + creds)
  - U9 Caddy routing + deployment + production cutover (approval-gated, rule 9)
NEXT ACTION: continue offline contract coverage (identity/user-lifecycle,
  attendance, KPI registry) — these are pure domain+contract, no DB needed.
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

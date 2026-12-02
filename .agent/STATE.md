# Gate Monitor — Migration State (recovery point)

CURRENT PHASE: U5 COMPLETE — visitor/occupancy/lockdown domain + use-cases + contract routes
CURRENT UNIT: U5 -> next U6 (events + real-time bus) or U5.1 (SQLx-backed sources, needs DB approval)
STATUS: COMPLETE
LAST SUCCESSFUL CHECKPOINT: U5 — gate-domain {visitor,occupancy,lockdown}; gate-application
  lockdown use-case + audit/events; gate-interfaces visitor routes; 65 tests pass;
  build/clippy/fmt clean; git diff additive rust/ only
CURRENT BLOCKER: none (U6 offline; U5.1 needs an authorized dev DB)
NEXT ACTION: U6 — typed event bus + SSE scaffolding in gate-interfaces; publish
  DomainEvent kinds (visitor/occupancy/lockdown). No DB needed.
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

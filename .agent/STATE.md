# Gate Monitor — Migration State (recovery point)

CURRENT PHASE: U4 COMPLETE — gates + scan domain aligned to real schema; GET /api/gates contract
CURRENT UNIT: U4 → next U4.1 (Postgres GateSource via SQLx + mount on app() with verified-principal role)
STATUS: COMPLETE
LAST SUCCESSFUL CHECKPOINT: U4 — gate-domain aligned to real gates/scans schema; injectable
  GateSource; GET /api/gates route + contract test; 45 tests pass; build/clippy/fmt clean
CURRENT BLOCKER: none
NEXT ACTION: U4.1 — add a PostgresGateSource (SQLx runtime) implementing GateSource;
  mount domain_router() on app() with a PgPool-backed state + verified-principal
  role extraction; add an offline contract test (done) — live-DB test gated.
NEXT ACTION: U1 — wire gate-infrastructure config into interfaces middleware + add a /metrics stub + typed AppError in gate-application.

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

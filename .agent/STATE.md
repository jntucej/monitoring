# Gate Monitor — Migration State (recovery point)

CURRENT PHASE: U1 COMPLETE — config wiring + /metrics stub + typed AppError
CURRENT UNIT: U1 → next U2 (RBAC policy engine backed by role_registry + security test suite)
STATUS: COMPLETE
LAST SUCCESSFUL CHECKPOINT: U1 — rust server boots over TCP; /api/health + /metrics live;
  cargo build/clippy/fmt clean; 15 tests pass; npm typecheck green
CURRENT BLOCKER: none
NEXT ACTION: U2 — back gate-rbac with the real role_registry/permission_state_machine
  via a Postgres SQLx provider; add security test suite (privilege escalation,
  horizontal bypass, expired token, invalid token, unauthorized event subscription,
  malformed/duplicate/replay device events).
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

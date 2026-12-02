# Gate Monitor — Migration State (recovery point)

CURRENT PHASE: U2 COMPLETE — RBAC policy engine backed by role_registry
CURRENT UNIT: U2 → next U3 (JWT verify + device binding + request chain)
STATUS: COMPLETE
LAST SUCCESSFUL CHECKPOINT: U2 — gate-rbac policy engine + SQLx provider; 22 tests pass
  (incl. 11 RBAC security tests: privilege escalation, horizontal bypass,
  inactive user, parent/child, operator gate scoping, fail-closed unknown role);
  cargo build/clippy/fmt clean
CURRENT BLOCKER: none
NEXT ACTION: U3 — implement JWT verify (jsonwebtoken) + device binding in
  gate-infrastructure::auth; wire a real request chain (auth→rbac→rate-limit→csrf→body)
  into gate-interfaces; add expired-token/invalid-token tests.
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

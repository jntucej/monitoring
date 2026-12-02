# Gate Monitor — Migration Plan

Independently verifiable units. Each has INPUT / IMPLEMENTATION / TEST / VERIFICATION / CHECKPOINT.
Only mark complete after verification with evidence (rule 23). Do NOT batch "rewrite everything".

## U0 — Scaffold + contract extraction  (THIS UNIT, IN PROGRESS)
- INPUT: recon of `withApiChain`/`withAuthorization`/`authContext` chain; production infra map.
- IMPLEMENTATION:
  1. `.agent/` state scaffold (done).
  2. `rust/` cargo workspace: crates {domain, application, infrastructure, interfaces, rbac}.
  3. Extract the canonical security-chain contract into a doc + a Rust mirror module skeleton
     so coexistence is provable.
- TEST: `cargo build` + `cargo fmt` + `cargo clippy` pass on workspace (baseline).
- VERIFICATION: `git diff` shows only additive `rust/` + `.agent/`; frontend untouched.
- CHECKPOINT: commit "gate: bootstrap rust workspace + .agent migration state".

## U1 — Cargo skeleton + error/result types
- typed errors, structured logging, config loading (env), health probe.

## U2 — RBAC policy engine (Rust mirror of authorization.ts)
- role + delegation + permission + resource-operation checks; server-authoritative.
- Security tests: privilege escalation, horizontal bypass, expired token, invalid token.

## U3 — Auth (JWT verify + device binding dh)
- token verify, device binding, session version invalidation.

## U4 — Domain: gates + scan + attendance
- gate pass, scan recording, same-direction guard; Postgres via SQLx.

## U5 — Domain: visitors + occupancy + lockdown

## U6 — KPI + analytics + audit
- KPI math in domain; audit write path; SSE event bus.

## U7 — AI Gateway (Rust, untrusted-model boundary)
- context builder → policy → structured action → validator → authz → execute → audit.

## U8 — Device adapters (Rust) + event bus

## U9 — Caddy routing: point selected /api/* to Rust behind same contract

## U10 — Frontend contract parity (per-route tests; switch backend pointer)

## U11 — Deployment (Docker) + observability (/metrics, tracing, audit)

## U12 — Mojo/MAX AI subsystem (BENCHMARK FIRST — rule 14/20)

## U13 — Worker SRE-loop review (keep unless measurable reason to rewrite)

## U14 — Final verification: architecture consistency, security, full test suite, deployment readiness, rollback plan.

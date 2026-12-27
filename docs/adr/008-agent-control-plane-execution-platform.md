# ADR-008 — Agent Control Plane & Execution Platform: Build on CEJOS Infrastructure, Not a Rust Binary

**Status:** Accepted (implementation baseline) · **Date:** 2026-12-27 · **Supersedes:** nothing (extends `docs/AI_ARCHITECTURE.md`, `docs/phase-verification/ai-console-agent-command-center-PRE-INVESTIGATION.md`)

---

## 1. Context

The build directive ("Rust-First AI Agent Control Plane & Execution Platform") asks for an
authoritative control plane and a real execution plane, and names Axum/Tokio/SQLx as
*candidate* technologies "where already appropriate." It also imposes three hard constraints
that interact:

- **§1.3** — "The Gate Monitor is an isolated system. Do not reset, rebuild, migrate, modify,
  or reduce its resources." and "Do not create a competing agent registry, orchestration
  database, or execution engine without first establishing why existing infrastructure cannot
  be reused."
- **§15** — "Evaluate existing dependencies before introducing new ones." and "Do not adopt a
  framework merely to... Do not introduce a second database or external workflow server without
  demonstrating why existing infrastructure is insufficient."
- **§1.2** — no servers/services may be started; everything must be offline-testable.

The repository contains exactly **one** Rust workspace: `rust/` with the `gate-*` crates
(`gate-domain`, `gate-application`, `gate-infrastructure`, `gate-interfaces`, `gate-events`,
`gate-ai`, `gate-rbac`). This workspace **is** the Gate Monitor. There is no other Rust
workspace, no autopilot crate, and no `8401` listener in `rust/`.

## 2. Decision

**The agent control plane and execution plane are built on the existing CEJOS execution
infrastructure** — Next.js API routes (`src/app/api`), the Node worker (`worker/`), PostgreSQL
(`src/lib/postgres.ts`), and the existing tool gateway / permission engine — **not** as a new
Rust binary or a new crate inside the Gate Monitor workspace.

The logical module boundaries the directive asks for (agent domain, policy/authorization,
lifecycle/control, execution orchestration, model gateway, delegation, budgets, events,
persistence, API) are realised as focused TypeScript modules under `src/lib/agent/execution/`
and `src/lib/model-gateway/`, each with a single responsibility and offline test coverage.

### Why this is the correct reuse, not a shortcut

1. **The only Rust workspace is the protected one.** Putting agent code in `rust/` would modify
   the Gate Monitor (§1.3 violation). Creating a *second* Rust workspace would introduce a new
   build/deploy/toolchain surface with no existing dependency to justify it (§15).
2. **CEJOS already owns the execution identity, authorization, and audit.** The permission
   engine (`model-runtime/permission-engine.ts`), the role/CSRF/step-up guards
   (`src/server/http/mutation-guard.ts`), the approval workflow (`operator_actions` + DB
   trigger), the outbox relay, and the trace pipeline (`agent_traces` + `tracer.ts`) are all
   TypeScript/Postgres. Rebuilding an authorization boundary in Rust would *duplicate* — not
   reuse — the one system the directive forbids competing with.
3. **The durable state already lives in Postgres.** Executions, events, manifests, approvals,
   and the usage ledger are all Postgres tables. A Rust service would need SQLx + a second
   connection pool + its own migrations — a second database access path for data that already
   has one (§15: "do not introduce a second database ... without demonstrating why existing
   infrastructure is insufficient"). It is insufficient to justify: the existing path is
   transactional, RLS-gated, and audited.
4. **Offline testability (§1.2).** The TypeScript modules are pure or mock-friendly and run
   under the existing vitest/node-test harness with no service. A Rust service would need a
   compilation + runtime harness that does not exist here.

### What is preserved from the directive

- **Three planes, distinct responsibilities** — control plane (admission/policy/kill-switch/
  budgets/delegation in `src/lib/agent/execution/`), execution plane (the dispatcher worker
  `worker/jobs/agent_execution_dispatcher.js`), observability plane (the inspection API +
  event log + usage ledger). They communicate only through durable Postgres rows and the
  outbox — never by pretending a status changed.
- **Desired vs observed state kept distinct** — `agent_executions.desired_state` (control
  plane) vs `observed_state` (execution plane), never conflated.
- **Honest termination** — the kill switch records intent (`desired_state='cancelling'`) and a
  termination report distinguishes REQUESTED / CONFIRMED / UNRESOLVED. It never reports a
  stopped execution merely because a row changed.
- **No privilege escalation through delegation** — `delegation.ts` computes the child's
  effective actions as the INTERSECTION of parent + child manifest, propagates scope unchanged,
  and rejects any identity/role change.
- **Secrets never stored or logged** — model providers hold a `credential_ref` pointer resolved
  through the existing permission engine; the usage ledger stores only integer token/cost
  measurements.

## 3. Consequences

- **Positive:** one authorization boundary, one execution identity, one execution history;
  every piece is offline-tested; no new toolchain, no second database, no protected-workspace
  modification. The vertical slice (launch → admission → durable QUEUED → dispatcher → truthful
  transitions → inspection) is complete and testable today.
- **Negative / accepted trade-off:** the execution plane is a Node worker, not a Rust binary.
  If a future requirement demands a genuinely separate, memory-safe execution runtime, the
  module boundaries here (`src/lib/agent/execution/*`) are the seam at which such a runtime
  would attach — the contract (durable rows + outbox + event log) is runtime-agnostic.
- **Neutral:** the external AUTOPILOT service (`127.0.0.1:8401`, source not in repo) remains an
  upstream executor behind the existing proxy; this ADR does not adopt or replace it.

## 4. Module ownership (the "crate" map, in TypeScript)

| Directive boundary | Module | Responsibility |
|---|---|---|
| Agent domain / registry | `src/lib/agent/execution/repository.ts` | Durable execution records + event log (reuses `agent_manifests`) |
| Policy / authorization | `src/lib/agent/execution/admission.ts` | Kill switch, role policy, manifest gate, budget sanity, delegation depth |
| Lifecycle / control | `src/lib/agent/execution/state-machine.ts`, `kill-switch.ts` | 14-state machine; honest termination tracking |
| Execution orchestration | `worker/jobs/agent_execution_dispatcher.js` | Claims QUEUED, drives observed state, honours cancellation |
| Model gateway | `src/lib/model-gateway/router.ts`, `repository.ts`, `usage-ledger.ts` | Safe routing/fallback; provider/preset config; token/cost accounting |
| Delegation | `src/lib/agent/execution/delegation.ts` | Bounded, non-escalating delegation |
| Budgets | `src/lib/agent/execution/budgets.ts` | Enforcement at execution/tool boundary |
| Events / trace | `agent_execution_events` table + `agent_traces` (existing) | Inspectable history |
| Persistence | `src/lib/postgres.ts` (existing) | Transactional, RLS-gated access |
| API integration | `src/app/api/sysadmin/agent-executions/*`, `model-gateway/*` | Auth-gated, CSRF/step-up-guarded endpoints |

## 5. References

- Build directive: "CEJOS — Build the Rust-First AI Agent Control Plane & Execution Platform" (§1.2, §1.3, §15).
- Pre-integration investigation: `docs/phase-verification/ai-console-agent-command-center-PRE-INVESTIGATION.md`.
- Gate Monitor isolation: `rust/Cargo.toml` (workspace members), `rust/README.md`.
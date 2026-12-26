# ADR-005 — Experience & Operations Layer

## Decision
Add an observable, testable experience layer to UniversityOS:
- a **durable execution-event backbone** (`services/event_bus.py`) emitting
  the frozen v1.0 event envelope;
- a **real execution engine** (`services/execution_engine.py`) that runs
  task → policy → memory → model and records every step;
- a **Command Center + University Workspace** (`apps/web/`) that renders ONLY
  backend-derived state (hybrid enterprise/futuristic design);
- a **Quality Harness** (`quality/`) with a 20-journey scenario library,
  synthetic fixtures, failure injection, failure replay, and Playwright
  browser E2E.

## Reason
The product must *prove* it behaves like a real operating institution, not a
collection of dashboards showing fake AI activity. The central invariant:
> **Every visible agent action corresponds to an actual task, event, tool
> invocation, policy decision, or verified result.**

## Design decisions
- **No new observability infrastructure.** We borrow the *ideas* of Langfuse
  (trace trees, tool inspection), Temporal (durable event histories, replay),
  LangGraph (human-in-the-loop interrupts/approvals), Playwright (browser
  journeys), and OpenTelemetry (trace/span metadata keys) — implemented on the
  existing stack (Postgres/Redis-ready outbox + FastAPI + a zero-build Node
  web server). No Temporal/Langfuse/Kafka/vector-DB service is introduced
  (frozen, 8 GB server).
- **Deterministic fallback is first-class.** When the model is unavailable the
  journey still runs to a terminal, recorded state and shows
  `MODEL_UNAVAILABLE` — never a crash and never a fabricated answer.
- **Operator mode + Hybrid visual design + Continuous testing** (the frozen
  experience choice): the Command Center can inspect, approve/reject, and
  replay; it does not grant agents unbounded autonomy.
- **Two audiences.** Command Center = operators/admins. University Workspace
  = students/faculty/officers (role-aware). Admin agent controls are not
  exposed to ordinary users.

## Alternatives considered
- Stand up Langfuse + Temporal + Kafka: rejected — 8 GB CPU-only host,
  already runs Gate Monitor; resource-risk without measurement.
- Decorative node-graph "Agent Universe": rejected — must be driven by real
  registry + event data, not invented network activity.

## Consequences
- Every UI screen maps to a real endpoint. Missing telemetry shows
  "Data unavailable", not 0.
- The Quality Harness is itself tested (its journey runner + 17 new web tests
  + 7 Playwright tests).
- Failure replay re-derives outcomes deterministically without re-executing
  external side effects.

## Approval required
No (reversible, isolated). Production deploy of the new Compose services
remains gated behind explicit user authorization.

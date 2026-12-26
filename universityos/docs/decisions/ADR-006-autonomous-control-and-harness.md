# ADR-006 — Autonomous Agent Control & Autonomous Quality Harness

Supersedes the "Operator mode + Continuous testing" decision in ADR-005.
This ADR freezes the user's 2026-11-28 experience decisions.

## Decision

**1. Agent control model: AUTONOMOUS (bounded)**

Agents may plan, delegate, execute tools, and recover from *bounded*
failures autonomously. They may **not** act unbounded. The boundary is
enforced deterministically (never by the model):

| Operation | Autonomous? |
|---|---|
| Read authorized institutional data | Yes |
| Retrieve documents / regulations | Yes |
| Generate reports / summaries | Yes |
| Delegate to other agents | Yes (bounded depth) |
| Retry failed read-only operations | Yes (bounded, ≤ manifest `max_retries`) |
| Create draft notices | Yes |
| Send official communications | **Approval required** (policy `require_approval`) |
| Modify academic records | **Explicit authorization** |
| Approve student requests | **Human decision** |
| Change permissions / roles | **Restricted** |
| Delete institutional records | **Explicit approval** |
| Change production infrastructure | **Separate authorization gate** |

> "An agent's ability to reason does not grant it permission to act."
> The runtime owns state transitions; agents propose, policy constrains,
> humans govern consequential decisions.

**2. Command Center appearance: HYBRID**
Enterprise-grade tables/dashboards/forms as the foundation; live agent
activity, workflow graphs, execution timelines and system topology as the
futuristic layer. (Already implemented in `apps/web/`; this ADR confirms it
remains the frozen direction.)

**3. Quality harness: AUTONOMOUS QA**
The harness is a separate quality-control system (not another university
agent) that continuously: discovers → tests → diagnoses → **repairs in an
isolated branch/environment within an approved scope** → re-verifies. It
must produce *verifiable evidence*, not just a "passed" label.

## Autonomous repair boundaries (frozen)

The harness **may**:
- create an isolated repair branch / sandbox;
- reproduce a UI or backend defect;
- modify code **within an approved scope** (bounded file list);
- add a regression test;
- run affected tests + the broader regression suite;
- generate a repair report;
- open a *proposed* merge request (never auto-merge).

The harness **must not**:
- change production database records;
- delete production data;
- bypass permissions;
- modify institutional policies;
- send real institutional communications;
- deploy unverified changes to production;
- restart or modify Gate Monitor without explicit authorization.

> **Autonomous development is allowed; unrestricted production control is
> not.**

## Where repair happens (frozen: HYBRID — option C)
- **MacBook**: coding agents, browser tests, resource-heavy QA.
- **Debian server**: isolated UniversityOS services, PostgreSQL, Redis,
  production-like workloads.
- This protects the 8 GB server and keeps Gate Monitor isolated.

## Design consequences
- The execution engine (`services/execution_engine.py`) is upgraded to run
  **agent-driven** plans with delegation depth limits, bounded retries and
  cancellation; consequential steps surface `requires_approval` instead of
  being auto-executed.
- A new `quality/repair/` bounded-repair harness detects a deliberately
  introduced defect, reproduces it, applies a **scoped** fix in isolation,
  and re-verifies — producing an evidence record. It cannot touch
  production or Gate Monitor.
- Every repair produces a `quality/reports/repair-<id>.json` evidence file.

## Alternatives considered
- **Operator mode only** (ADR-005): rejected — the user wants agents to
  complete authorized workflows autonomously, not wait for a human at every
  step.
- **Unrestricted autonomous production control**: rejected — high
  consequence without proven release gates; violates the "never bypass
  approvals / never touch production unilaterally" rule.
- **Kafka / separate vector DB / multi-LLM fleet**: rejected — 8 GB host,
  Postgres outbox + Redis is sufficient at this scale (frozen, §16 "what
  not to build yet").

## Approval required
No (reversible, isolated). Autonomous development and testing proceed.
Production deployment of any UniversityOS service remains gated behind
explicit user "yes deploy".

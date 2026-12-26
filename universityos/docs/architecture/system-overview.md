# UniversityOS — System Overview

Version: 1.0 (frozen) · Scope: Layer 0 contract specification. Documents proposed contracts, not implemented behavior.

## Product

UniversityOS is a multi-tenant SaaS platform for Indian universities and autonomous colleges. Initial institution: JNTUHCEJ. It is an institutional workflow, intelligence, integration and automation platform — not a chatbot. 70–80% of routine operations are deterministic software; tiny local models perform language understanding; institutional authority remains with humans.

## Components & Boundaries

| Component | Language | Responsibility | Must NOT Do |
|---|---|---|---|
| Web / API (`apps/web`) | TypeScript / Next.js | UI, API client, session auth, tenant-aware navigation | Enforce policy, store secrets, fabricate operational metrics |
| AUTOPILOT runtime (`services/autopilot`) | Python | Task lifecycle, agent registry, deterministic planning, execution tracking, retries, cancellation, correlation | Embed UniversityOS domain assumptions (reusable independently) |
| Memory Engine (`services/memory-engine`) | Rust | Record validation, tenant/scope-aware retrieval, prioritization, token budgeting, context assembly/compression, provenance, dedup, expiration | Become a second storage engine; let model output overwrite authoritative records |
| Policy Engine (`services/policy-engine`) | Rust | Deterministic deny-by-default capability checks, tenant isolation, approval binding, audit events | Use model-generated authorization decisions |
| Model Gateway (`services/model-gateway` + runtime) | Python interface / Rust optional | Runtime discovery, bounded inference, structured output validation, health status, graceful unavailability | Hardcode one vendor; issue privileged actions; send confidential data externally without authorization |
| Worker (`services/worker`) | Python | Executes agent packages through AUTOPILOT, bounded concurrency (1–2) | Run unbounded loops; modify production systems |
| PostgreSQL | SQL | Authoritative persistent application data; institutional facts; tasks; audit | Public ports; become a second authoritative student/attendance DB for Gate Monitor |
| Redis | — | Working memory, execution state, queue coordination, TTLs | Act as permanent source of truth |
| Ollama local model (`qwen2.5:3b` selected) | GGUF | Intent classification, extraction, short summaries, query rewriting | Load multiple models at once; exceed concurrency 1; authorize anything |

## Communication Model

- **APIs**: HTTP/JSON, `/api/v1` base path, correlation IDs on every request; see `docs/contracts/api-conventions.md`.
- **Events**: Typed event envelope, at-least-once delivery, idempotent consumers, explicit versions; see `docs/contracts/event-contract.md`.
- **Task flow**: `Web/API → AUTOPILOT task → policy check (Rust) → agent execution → memory context (Rust) → model gateway (optional) → validated structured result → event → audit`.
- **Institutional edge**: Outbound-initiated secure connectivity from institution to central plane (Tailscale/private tunnel). No public database ports; no inbound ports opened for institutions.

## Tenancy

- Hierarchy: `Platform → Tenant (University) → Institution (College) → Departments`.
- JNTUH / JNTUHCEJ are distinct levels; they may share university-level regulations but have separate operational data and permissions.
- `tenant_id` is assigned by trusted authentication/system configuration only — never from model output or user-supplied JSON.

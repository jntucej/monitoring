# Gate Monitor — Target Architecture

Rust is the authoritative application control plane. React is the presentation
layer. Mojo is specialized AI compute only where benchmark-justified.

```
        ┌───────────────────────────┐
        │ React + TypeScript UI     │  (existing Next.js 16, 464 pages, 957 API routes)
        │ web / desktop / mobile    │
        └─────────────┬─────────────┘
                      │  API / SSE / WS (stable /api/* contract)
                ┌──────▼──────┐
                │ Caddy proxy │  compose/Caddyfile (L2/L3 headers, CVE-2025-29927 strip)
                └──────┬──────┘
        ┌───────────────┴───────────────────────┐
        │             Rust Core                   │
        │  Axum + Tokio + Tower + Serde + SQLx   │
        │  ─────────────────────────────          │
        │  Auth: JWT verify + device binding (dh) │
        │  RBAC: role + delegation + permission   │
        │        + resource-operation check      │
        │  Security chain (mirror api-chain):    │
        │    rate-limit → CSRF → body validate    │
        │  Domain: gates/scan/attendance/visitor │
        │        /occupancy/kpi/audit            │
        │  AI Gateway (untrusted-model boundary) │
        │  Observability: /metrics, tracing, audit │
        └──────┬───────────────────┬──────────────┘
               │                   │
        ┌──────▼──────┐    ┌───────▼─────┐
        │  PostgreSQL │    │    Redis     │
        │  17 + RLS   │    │ rate-limit / │
        │ gate_monitor│    │ session cache│
        └─────────────┘    └──────┬──────┘
                                   │  events / SSE / WS
                        ┌──────────▼──────────┐
                        │  AI Boundary          │
                        │  Rust AI Gateway ─►   │
                        │  Mojo / MAX (LLM     │
                        │  compute, benchmark) │
                        │  fallback runtimes:  │
                        │  llama.cpp / MLX /   │
                        │  OmniRoute proxy     │
                        └─────────────────────┘
```

## Module boundaries (cargo workspace crates)
- `domain`      — business logic, no framework deps (authz policy, gate rules, KPI math)
- `application` — use-cases / services that orchestrate domain (Axum handlers call these)
- `infrastructure` — Postgres (SQLx), Redis, LLM proxy, device I/O
- `interfaces`  — Axum routes, SSE/WS, OpenAPI, error mapping (the contract)
- `rbac`        — server-authoritative policy engine (extracted from authorization.ts)

## Hard rules
- No unnecessary microservices. One modular Rust app first.
- Business logic independent of Axum/PG/Redis/React/Mojo.
- Model output is ALWAYS untrusted. Rust validates + authorizes + audits before execution.
- Coexistence: Rust serves the same /api/* contract; React switches backend pointer per-route only
  after per-route contract tests pass (migration compatibility rule 19).

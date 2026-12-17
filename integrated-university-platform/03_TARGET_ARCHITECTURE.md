# 03 — Target Architecture (PROPOSED — to be approved in Stage 1)

Design goal: **minimum necessary infrastructure, maximum institutional capability.** No Kubernetes,
no Kafka, no service mesh, no second Ollama, no second Postgres server, no new broker.

## Principles
1. UniversityOS = coordination/intelligence backbone. Domain modules keep their own lifecycle + data.
2. Shared identity (Keycloak), shared observability (mon_*), shared Postgres instance with
   **separate databases + scoped roles**, shared single Ollama runtime.
3. All cross-system state exchange via **API + versioned events**; no direct cross-schema writes.
4. Gate Monitor stays read-only-from-UniversityOS; no migrations/restarts/resource changes.
5. AUTOPILOT is governed: deterministic policy checks, least privilege, tenant-aware memory, human
   approval for high-impact actions. LLM plans are never permissions.
6. CEJ OS is the human control/oversight surface, not a source of truth.

## Component plan

### A. Identity & tenant context
- Keycloak = single identity authority. One realm per tenant (initial `jntuhcej`).
- Service-to-service: OAuth2 client-credentials, audience per target service. No shared secret across
  security boundaries.
- `tenant_id` from trusted auth only — never from request JSON or model output.
- Correlation ID on every request + event.
- Each service enforces its own RBAC at its boundary; frontend visibility is never authorization.

### B. Integration Hub (reuse UniversityOS `integration_hub.py`)
Service registration (config-as-data, owned by control plane), API routing, contract validation,
authn/authz, event routing, bounded retries (exponential backoff + explicit budget), idempotency
(dedupe on `idempotency_key`), timeouts (5s health / 30s data, per-connector override), circuit
breaker where appropriate, audit logging, health reporting. No per-module duplication of this.

### C. Domain APIs (explicit, verified before proposing new endpoints)
- Campus OS (inside Gate Monitor): student/academic status, authorized workflows, admin ops — read
  via the existing read-only connector; writes only under approved workflow + institutional auth.
- Gate Monitor: read-only monitoring events + read-only event consumption.
- Sentinel: security alerts, incident state, investigation status (build or source — see 20).
- AUTOPILOT: task creation, execution/recovery status, approval requirements.
- CEJ OS: mission visibility, approval UI, operator commands, audit.

### D. Event architecture
Reuses frozen envelope v1.0. Candidate cross-service types (PROPOSED):
`service.health`, `security.incident`, `security.threat.intel`, `access.event` (from Gate Monitor,
best-effort — Gate keeps working if bus is down), `autopilot.task.state`, `audit.record`,
plus mission flow types `mission.requested/completed/failed`, `approval.requested/granted`,
`student.created/updated`, `academic.attendance.recorded`, `academic.eligibility.updated`,
`gate.entry.recorded`, `gate.exit.recorded`.
Mechanism: **reuse existing transactional outbox** (`domain_outbox` in Gate; `event_outbox` in
autopilot_runtime) + idempotent consumers + dead-letter + schema-compatibility checks + tracing.
Avoid new PII in payloads.

## Shared-vs-isolated decisions (summary; full rationale in 06)

| Infra | Decision | Why |
|---|---|---|
| Postgres | **Shared instance, separate DBs** (`gate_monitor`, `autopilot_runtime`, + new `universityos`), scoped roles, conn limits | One server meets capacity; separation gives isolation without a 2nd server |
| Redis | **Shared instance, separate ACL namespace** | Working state only; no permanent truth |
| Ollama | **Single runtime**, qwen2.5:3b, concurrency 1, systemd mem cap | Adding a 2nd runtime wastes the tightest RAM budget |
| Rust mem/policy | Embedded in UniversityOS services | Not shared with Gate; keep isolated |
| AUTOPILOT | Separate container + separate DB (already isolated) | Preserves existing boundary |
| Observability | Reuse `mon_*` read-only | No new broker |
| Identity | Keycloak central | One authority |

Diagram (logical, target):

```
            +---------------------- shared host / shared Postgres ----------------------+
  Caddy --> gate_web(Next/Campus OS) --RO connector--> [UniversityOS control plane]
                |   gate_postgres: gate_monitor | autopilot_runtime | universityos        |
                v            (shared instance, separate DBs, scoped roles)               |
  Keycloak <-- SSO/federation (all services)          |                                  |
  gate_autopilot(:8401) <-- task.state/approval --> [Integration Hub + event bus]       |
                ^                                     | (outbox -> consumers, DLQ)       |
  Ollama qwen2.5:3b <-- model-gateway (bounded, 1)    |                                  |
  Sentinel (build/source) -- security.* --> [policy eval -> AUTOPILOT -> approval -> act]
  mon_* <-- read-only scrape (all services)          [CEJ OS = human control/oversight]
```

Gate Monitor isolation preserved: no write/restart/rebuild/resource change from UniversityOS.

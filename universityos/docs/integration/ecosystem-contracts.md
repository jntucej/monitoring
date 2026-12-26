# Ecosystem Integration Contracts

Version: 1.0 · Status: PROPOSED (supersedes nothing frozen) · Scope: UniversityOS control plane
(`/root/universityos`), Gate Monitor, Sentinel (planned), AUTOPILOT runtime.

This document is **documentation-only**. It defines the contracts that the first integration
increment implements; it does not change application code in protected repos.

## 1. Design invariants (from directive + frozen ADRs)

- **One ecosystem ≠ one app / DB / runtime.** Shared identity, communication, monitoring and
  intelligence via well-defined interfaces. Each system keeps its own lifecycle and database.
- **No uncontrolled cross-database writes.** All cross-service state exchange is via **API** or
  **versioned events**.
- **Identity is centralized (Keycloak), authorization is local.** Each service enforces its own
  RBAC at the boundary; frontend role visibility is never trusted as authorization.
- **Failure isolation.** A failure in Sentinel/AUTOPILOT must not stop Gate Monitor. The registry
  and event bus degrade gracefully and never cascade.
- **Gate Monitor is protected.** No migrations, restarts, rebuilds, resource changes, or auth-model
  changes are authorized by this document.
- **AUTOPILOT frozen decisions stand.** Concurrency=1, model gateway, worker model, budgets are
  unchanged; no ADR amendment is implied here.

## 2. Service registry (centralized service registration)

A single source of truth for "who is in the ecosystem and how do I reach it."

### Registry entry (v1)

```json
{
  "service_id": "gate-monitor",
  "display_name": "Gate Monitor",
  "role": "physical-access-security",
  "endpoint": {
    "health": "http://127.0.0.1:80/api/health",
    "api_base": "http://127.0.0.1:80/api/v1",
    "auth": {"type": "keycloak-client", "client_id": "gate-monitor", "method": "client-credentials"}
  },
  "owner": "gate-monitor-team",
  "lifecycle_owner": "gate-monitor",
  "fault_domain": "A",
  "criticality": "production-critical",
  "version": "1.0"
}
```

### Rules
- The registry is **owned by the UniversityOS control plane**. Other services never write it
  directly; they are *described* here (config-as-data), and their *live status* is derived by
  health polling (next section).
- Adding a service = adding one registry entry + (optionally) a Keycloak client + an event
  producer/consumer. No code change in the other service.
- `fault_domain` groups services whose failure may correlate (A = campus physical, B = security
  intel, C = AI/automation, shared = observability).

## 3. Service health federation

UniversityOS control plane runs a **read-only health poller** against each registry entry's
`endpoint.health`. It never writes to the target.

### Probe semantics
- HTTP 200/204 or the service's documented success body → `UP`.
- Keycloak: a `401` on the admin realm endpoint is `UP` (service is running, auth wall intact);
  connection failure is `DOWN`.
- Any timeout / connection error → `DOWN` (recorded, not propagated as a failure to callers).
- Poll interval: 30s. Consecutive failures ≥ 3 → `DEGRADED` → `DOWN`. No auto-remediation.

### Unified health view (GET `/api/v1/ecosystem/health`)
```json
{
  "generated_at": "2026-12-15T09:50:00Z",
  "overall": "degraded",
  "services": [
    {"service_id": "gate-monitor", "state": "UP",   "latency_ms": 12, "version": "1.0"},
    {"service_id": "autopilot",    "state": "UP",   "latency_ms": 4,  "version": "0.1.0"},
    {"service_id": "identity",     "state": "UP",   "latency_ms": 20, "note": "401=up"},
    {"service_id": "observability","state": "UP",   "latency_ms": 8},
    {"service_id": "ai-engine",    "state": "DOWN", "latency_ms": 2500, "note": "ollama bind", "detail_ref": "docs/integration/ecosystem-baseline.md#5"}
  ],
  "incidents_open": 1
}
```

## 4. Event schema registry (versioned, shared)

Reuses the frozen UniversityOS **event envelope v1.0** (`docs/contracts/event-contract.md`) and
adds cross-service event types. Consumers reject unsupported `event_version`.

### Envelope (unchanged, for reference)
```json
{
  "event_id": "uuid", "event_type": "service.health", "event_version": "1.0",
  "tenant_id": "uuid", "occurred_at": "iso8601", "producer": "universityos-registry",
  "correlation_id": "uuid", "causation_id": null, "idempotency_key": "service.health:gate-monitor:1734200000",
  "payload": { }
}
```

### Cross-service event types (v1.0)
| `event_type` | Producer | Payload | Consumer(s) |
|---|---|---|---|
| `service.health` | UniversityOS registry | `{service_id, state, latency_ms, note}` | observability, incident correlator |
| `security.incident` | Sentinel | `{incident_id, severity, source_service, summary}` | UniversityOS, Gate Monitor (display only) |
| `security.threat.intel` | Sentinel | `{threat_id, ioc, confidence, affected_services[]}` | UniversityOS, AUTOPILOT (analysis) |
| `access.event` | Gate Monitor | `{event_id, kind, device_id, outcome}` | UniversityOS, Sentinel (correlation) |
| `autopilot.task.state` | AUTOPILOT | `{task_id, state, agent_key, requires_approval}` | UniversityOS |
| `audit.record` | any | `{actor, action, resource, outcome, ref}` | central audit store |

### Delivery & idempotency
- At-least-once; consumers dedupe on `idempotency_key`. **No duplicate consequential operation.**
- Event streams never carry secrets or raw model prompts.
- A failed producer must not block its own primary path (Gate Monitor keeps working if the
  event bus is down — `access.event` is emitted best-effort).

## 5. Identity & authorization integration

- **Keycloak is the identity authority.** One realm per tenant (initial: `jntuhcej`).
- **Service-to-service auth:** client-credentials OAuth2 (`audience` = target service's API).
  Each service issues/verifies tokens for its own clients; no shared client secret across
  security boundaries.
- **Role/permission mapping:** a tenant-scoped role map (Keycloak role → service-local
  capability) is defined per service. UniversityOS exposes a *read* view of the map; it does not
  write other services' role stores.
- **Audit:** every consequential cross-service call is recorded in the central audit store with
  `{actor, action, resource, outcome}`. Frontend role visibility is never used as authorization.

## 6. Observability (shared)

- **Metrics:** each service exposes Prometheus text. The shared `mon_prometheus` scrapes all
  targets (read-only). No new broker/DB.
- **Logs:** `mon_loki` + `mon_alloy` (existing). Services ship structured logs; no new infra.
- **Incident correlation:** the UniversityOS correlator consumes `service.health` +
  `security.incident` + `access.event` and emits a single correlated incident view. Correlation is
  read-only analysis; it never mutates any service.

## 7. Retry / timeout / idempotency (service-to-service)

- Timeouts: 5s health, 30s data API (per-connector override allowed).
- Retries: exponential backoff, **explicit budget** (default 3 attempts, capped total time),
  jitter to avoid thundering herd.
- Idempotency: all write-side cross-service operations carry a stable `idempotency_key`;
  read-side is idempotent by nature.
- Backpressure: producers of `security.*`/`access.*` drop-and-log (never block the operational
  path) when the bus is saturated; the bus itself is bounded.

## 8. Fault isolation

- Each service is independently deployable/restartable.
- The registry + event bus are **additive side-channels**: Gate Monitor's primary request/response
  path does not depend on them. Sentinel/AUTOPILOT failure ⇒ their `service.health` is `DOWN`;
  Gate Monitor keeps serving.
- No service silently consumes another's reserved resources (resource budgets stay frozen).

## 9. Acceptance criteria mapping

| Directive acceptance | Where covered |
|---|---|
| Each service independently deployable/restartable | §8 (no hard dependency) |
| Authenticated service-to-service works | §5 (client-credentials) |
| Unauthorized service communication rejected | §5 (401 on unauth; admin wall verified) |
| Events delivered/validated/processed reliably | §4 (envelope + dedupe) |
| Duplicate events don't duplicate consequential ops | §4 idempotency_key |
| Failures don't cascade | §8 |
| Central monitoring reports health accurately | §3 + §6 |
| Cross-service incident workflows end-to-end | §4 + §6 (correlator) |
| AUTOPILOT executes only permitted actions | AUTOPILOT frozen policy (unchanged) |
| Gate Monitor remains operational & isolated | §1 invariants + §8 |
| Reproducible test evidence | see integration test suite (`tests/integration/`) |

## 10. What this document does NOT do

- Does not rename `public.omniroute_usage_ledger` or `provider_key` values (frozen migration
  identifiers — historical data, live provider is local Ollama).
- Does not restart/rebuild/reconfigure Gate Monitor.
- Does not change AUTOPILOT concurrency, gateway, worker model, or budgets.
- Does not introduce a new broker, DB, or vector store.
- Does not claim the LLM path is fixed — it is recorded as **BROKEN, REQUIRES AUTHORIZATION**
  (Ollama bind) in the baseline.

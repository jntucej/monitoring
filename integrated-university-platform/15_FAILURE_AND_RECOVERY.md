# 15 — Failure & Recovery

Design goal: **failure isolation.** A fault in Sentinel / AUTOPILOT / event bus must never stop Gate
Monitor. The registry and event bus are additive side-channels; Gate's primary request/response path
does not depend on them.

## Failure → behavior (target)
| Failure | Expected behavior |
|---|---|
| Model gateway / Ollama down | `MODEL_UNAVAILABLE`; workflows pause or run deterministic paths; no crash |
| Agent/worker crash | Bounded restart within budget; task marked failed (never silently "succeeded"); retry exp-backoff |
| DB (universityos) unavailable | Control plane reports degraded; Gate Monitor unaffected (separate DB) |
| Integration service down | Its `service.health` = DOWN; others continue; no cascade |
| Event bus saturated | Producers drop-and-log (never block operational path); bus bounded; DLQ for poison events |
| Memory service failure | Deterministic retrieval fallback or explicit unavailability; no unbounded loops |
| Retry storm | Explicit retry budget (default 3 attempts, capped total time) + jitter |

## Recovery guarantees
- At-least-once delivery + **idempotent consumers** → duplicates never duplicate consequential ops.
- DLQ + replay for recoverable poison events; poison after max retries stays quarantined, audited.
- Gate Monitor emits `access.event` **best-effort** — continues serving if bus is down.
- No auto-remediation of protected systems (no restart of Gate, no migration).

## Tests to run (Stage 7)
Tenant isolation; RBAC + service authz; API authn; contract validation; DB access boundaries;
event delivery reliability + idempotency; retry behavior; model-gateway failure; agent failure;
worker crash; DB unavailability; integration service unavailability; memory service failure;
recovery + backpressure. Include **chaos** runs (existing `quality/chaos`) and scenario harnesses.

## Observability & operational controls
- Health / readiness / liveness endpoints per service; graceful shutdown; connection pooling.
- Resource-exhaustion behavior = graceful degradation (inference first), per 06.
- Backup/restore per DB (existing Gate procedure + UniversityOS DB). Rollback: non-destructive,
  documented + tested.
- "Unit tests passing" alone does **not** equal production readiness (per mission §8).

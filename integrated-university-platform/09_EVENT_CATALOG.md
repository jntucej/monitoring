# 09 — Event Catalog

Envelope (frozen v1.0, VERIFIED IMPLEMENTATION in UniversityOS `event-contract.md`):
```json
{"event_id":"uuid","event_type":"...","event_version":"1.0","tenant_id":"uuid",
 "occurred_at":"iso8601","producer":"...","correlation_id":"uuid","causation_id":null,
 "idempotency_key":"...","payload":{}}
```
Semantics: at-least-once; idempotent consumers; duplicates never duplicate consequential ops
(dedupe on `idempotency_key`); streams never carry secrets or raw model prompts.

## Well-known event types (v1.0, existing contract)
`task.created, task.state.changed, agent.selected, agent.completed, approval.required,
approval.granted, approval.rejected, memory.record.created, connector.health.changed`

## Cross-service additions (PROPOSED — see 03/08; not yet consumed by Gate/Sentinel)
| event_type | Producer | Payload | Consumers |
|---|---|---|---|
| `service.health` | UniversityOS registry | service_id, state, latency_ms | observability, correlator |
| `access.event` | Gate Monitor | event_id, kind, device_id, outcome | UniversityOS, Sentinel |
| `security.incident` | Sentinel | incident_id, severity, source, summary | UniversityOS, Gate (display only) |
| `security.threat.intel` | Sentinel | threat_id, ioc, confidence, affected_services | UniversityOS, AUTOPILOT |
| `autopilot.task.state` | AUTOPILOT | task_id, state, agent, requires_approval | UniversityOS |
| `audit.record` | any | actor, action, resource, outcome, ref | central audit store |
| `student.created` / `student.updated` | Campus OS | student_id (no PII in payload) | UniversityOS |
| `academic.attendance.recorded` | Campus OS | record_ref, period | policy → eligibility |
| `academic.eligibility.updated` | UniversityOS policy | student_ref, status | notifications |
| `gate.entry.recorded` / `gate.exit.recorded` | Gate Monitor | event_ref, gate_id, time | UniversityOS, CEJ OS |
| `mission.requested/completed/failed`, `approval.requested/granted` | UniversityOS/AUTOPILOT | mission_id, approval_ref | CEJ OS, audit |

## Delivery mechanism
Reuse existing **transactional outbox** (`domain_outbox` in Gate; `event_outbox` in
autopilot_runtime). No new broker/Kafka. Consumers: idempotent, bounded retry (exp backoff,
explicit budget), **dead-letter queue** for poison events, schema-compatibility check on
`event_version`, full tracing via correlation/causation IDs.
Gate Monitor emits `access.event` **best-effort** — Gate keeps serving even if the bus is down.

## PII discipline
Event payloads carry entity references, not personal records. Confidential/restricted data is not
emitted to event streams by default.

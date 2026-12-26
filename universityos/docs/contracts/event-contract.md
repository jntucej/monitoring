# Event Contract (v1.0)

Events connect components without tight coupling.

## Envelope

```json
{
  "event_id": "uuid",
  "event_type": "task.created",
  "event_version": "1.0",
  "tenant_id": "uuid",
  "occurred_at": "2026-11-28T06:00:00Z",
  "producer": "autopilot",
  "correlation_id": "uuid",
  "causation_id": null,
  "idempotency_key": "unique-key",
  "payload": { "task_id": "uuid" }
}
```

## Properties

- Globally unique `event_id` (UUID, no sequential DB IDs).
- Explicit `event_version` (major.minor); consumers reject unsupported versions.
- Tenant scope on every event.
- Producer identity.
- `correlation_id` traces a workflow; `causation_id` links to the event that caused this one.
- `idempotency_key` allows consumers to dedupe.
- Typed payloads (schema per `event_type`).

## Delivery Semantics

**At-least-once**, with idempotent consumers. Exactly-once is NOT claimed. Duplicate delivery must not duplicate protected operations (enforced by idempotency keys + consumer dedupe). Event streams never carry secrets or raw model prompts.

## Well-known Event Types (v1.0)

`task.created`, `task.state.changed`, `agent.selected`, `agent.completed`, `approval.required`, `approval.granted`, `approval.rejected`, `memory.record.created`, `connector.health.changed`

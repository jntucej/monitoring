# Task Contract (v1.0)

A task is the fundamental unit of work in AUTOPILOT.

## Task Object

```json
{
  "id": "uuid",
  "tenant_id": "uuid",
  "type": "academic.regulation.query",
  "status": "pending",
  "priority": "normal",
  "requested_by": { "user_id": "uuid", "role": "student" },
  "input": { "question": "Explain the attendance requirement" },
  "assigned_agent": "academic-agent",
  "capabilities_required": ["academic.read"],
  "correlation_id": "uuid",
  "created_at": "2026-11-28T06:00:00Z",
  "updated_at": "2026-11-28T06:00:00Z",
  "schema_version": "1.0"
}
```

## Lifecycle

```
pending -> queued -> running -> completed | failed | cancelled
                      |-> waiting_approval -> running | failed | cancelled
                      |-> waiting_input -> running | failed | cancelled
                      |-> retrying -> running | failed
```

**Terminal states**: `completed`, `failed`, `cancelled` — a terminal task can never resume.

## Rules

1. Every state transition is validated; invalid transitions are rejected (and audited).
2. Retries require an explicit retry policy with bounded attempts.
3. Approval is a separate state transition (`waiting_approval`), never an informal agent message.
4. Every task records initiating user + tenant; the tenant comes from the authenticated principal.
5. Execution is idempotent where the underlying operation allows it (idempotency key on submission).
6. Every transition is auditable (actor, from, to, timestamp, correlation ID).
7. Unsupported `schema_version` payloads are rejected.

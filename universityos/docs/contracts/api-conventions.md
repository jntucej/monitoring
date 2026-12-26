# API Conventions (v1.0)

## Conventions

| Area | Convention |
|---|---|
| Base path | `/api/v1` |
| Format | JSON |
| Authentication | Trusted authenticated principal (session) |
| Tenant | Derived from trusted identity/context — never from request JSON |
| IDs | UUID |
| Dates | ISO 8601 UTC |
| Pagination | Cursor-based |
| Errors | Stable machine-readable error codes |
| Tracing | Correlation ID on every request, echoed in errors and events |
| Compatibility | Explicit API/schema versioning; breaking changes only at major version |

## Standard Error Payload

```json
{
  "error": {
    "code": "PERMISSION_DENIED",
    "message": "The requested operation is not permitted.",
    "correlation_id": "uuid",
    "retryable": false
  }
}
```

Stable codes include: `VALIDATION_ERROR`, `PERMISSION_DENIED`, `TENANT_MISMATCH`, `NOT_FOUND`, `MODEL_UNAVAILABLE`, `APPROVAL_REQUIRED`, `RATE_LIMITED`, `INTERNAL_ERROR`, `UNSUPPORTED_VERSION`.

## Initial Logical API Groups (interface reservations — not all endpoints are built in Layer 0)

```
/api/v1/health
/api/v1/tasks
/api/v1/agents
/api/v1/approvals
/api/v1/memory
/api/v1/events
```

## Rules

- No secrets in request/response bodies.
- Frontend never enforces policy; every action is re-authorized server-side.
- Model-generated content is validated before it may appear in API responses; unvalidated model output is never returned as institutional fact.

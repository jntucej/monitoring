# 08 — API Contracts

Base path `/api/v1`, JSON, UUIDs, ISO-8601 UTC, cursor pagination, correlation ID on every request,
stable machine-readable error codes. (Frozen `docs/contracts/api-conventions.md`.)

Error payload:
```json
{"error":{"code":"PERMISSION_DENIED","message":"...","correlation_id":"uuid","retryable":false}}
```
Stable codes: `VALIDATION_ERROR, PERMISSION_DENIED, TENANT_MISMATCH, NOT_FOUND,
MODEL_UNAVAILABLE, APPROVAL_REQUIRED, RATE_LIMITED, INTERNAL_ERROR, UNSUPPORTED_VERSION`.

Rules: no secrets in bodies; frontend never enforces policy (re-authorized server-side); model output
validated before appearing as institutional fact; tenant from trusted identity only.

## UniversityOS control plane (existing + reserved, per api-conventions)
```
GET  /api/v1/health
/api/v1/tasks        (create, status, recovery)
/api/v1/agents       (registry, capabilities)
/api/v1/approvals    (require, grant, reject; bound to exact action+target+params, expires_at)
/api/v1/memory       (tenant/scope-aware records)
/api/v1/events       (publish/consume, idempotency_key)
```

## Cross-service endpoints (PROPOSED — verify against live services before building)
| Capability | Source | Endpoint (proposed) | Auth |
|---|---|---|---|
| Gate health | Gate Monitor | `GET /api/health` (existing) | public/RO |
| Gate read events | Gate Monitor | read-only connector (existing `gate_monitor_connector.py`) | client-credentials |
| Student/academic status | Campus OS (Gate DB) | read-only via connector | client-credentials + RO role |
| Security incident | Sentinel | `POST /api/v1/security/incidents` (when built) | client-credentials |
| Task state | AUTOPILOT | `GET /:8401/health` (existing) + `/api/v1/tasks` | client-credentials |
| Unified ecosystem health | UniversityOS registry | `GET /api/v1/ecosystem/health` (proposed, read-only poller) | authenticated |

## Service-to-service auth
OAuth2 client-credentials, audience = target service client_id. Each service verifies its own tokens.
No shared secret across security boundaries. Keycloak realm `jntuhcej`.

## Verification status
- UniversityOS contracts: VERIFIED IMPLEMENTATION (schema + docs), endpoints not all built in Layer 0.
- Gate Monitor `/api/health`: VERIFIED DEPLOYMENT.
- Ecosystem health endpoint + Sentinel endpoints: PROPOSED (not built).

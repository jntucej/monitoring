# 10 — Integration Matrix

Rows = capabilities the mission requires; columns = where they live today vs target. Labels:
VER / PARTIAL / MISSING / BROKEN / PROPOSED.

| Capability | Today | Evidence | Target |
|---|---|---|---|
| Gate entry/exit + occupancy (read) | VER DEPLOYMENT | `gate_web` live, `/api/health` 200 | RO connector → events → CEJ OS |
| Campus OS student/academic data | VER IMPL (in Gate) | migration 20270131000051 | RO read via connector, no 2nd DB |
| Identity federation | PARTIAL | Keycloak present, only Gate wired | Wire AUTOPILOT + UniversityOS clients |
| Central health registry | MISSING | baseline §6 | `GET /api/v1/ecosystem/health` (safe first increment) |
| Unified event schema consumed by all | PARTIAL | contract v1.0 exists, not consumed | Consumers + outbox/DLQ |
| Cross-service incident correlation | MISSING | baseline §6 | Read-only correlator over events |
| AUTOPILOT governed execution | VER DEPLOYMENT | `gate_autopilot` :8401 live | Policy-bound, approval-gated |
| AUTOPILOT bypass of RO connector | guarded | policy engine deny-by-default | Keep: no write path to Gate |
| LLM/document intelligence | BROKEN | baseline §5 (Ollama bind) | Rebind Ollama (auth) then wire gateway |
| Sentinel security incidents | MISSING | no service | Build/source — decision needed |
| CEJ OS live status | PARTIAL (mock data) | `/sysadmin` "mock data" | Bind to real `/api/v1/*` + health |
| Tenant isolation | PARTIAL | per-DB roles; tenant scoping in contract | Enforce + test tenant-aware memory |

## Safe first increment (recommended, no infra change)
"Service Health Federation & Unified Registry" — a new read-only UniversityOS endpoint that polls
each live service's health endpoint and publishes `service.health`, exposing one unified view.
No restart, no Gate DB write, no new infra. Satisfies "central monitoring reports health" +
"services independently restartable."

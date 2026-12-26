# REQUIREMENTS_TRACEABILITY

Allowed statuses: NOT_STARTED · PLANNED · IMPLEMENTING · IMPLEMENTED ·
TESTED · VERIFIED · BLOCKED · DEFERRED (and PARTIAL for implemented-but-not-fully-verified).

| Req ID | Phase | Architecture Doc | Source Files | Test Cases | Status |
|---|---|---|---|---|---|
| REQ-DISC-01 | Discovery | `docs/implementation/environment-discovery.md` | — | Manual/CLI inspection (`uname`,`free`,`docker ps`) | VERIFIED |
| REQ-DISC-02 | Discovery | `docs/implementation/model-benchmark.md` | `scripts/benchmark_models.py` | Benchmark suite (8 tasks × 5 models, real inference) | VERIFIED |
| REQ-P0-01 | Phase 0 | `docs/architecture/system-overview.md` | `packages/contracts/schemas/*`, `packages/contracts/examples/*`, `docs/contracts/*` | `tests/contracts/*`, `tests/security/*`, `tests/architecture/*` (60) | VERIFIED |
| REQ-P1-01 | Phase 1 | `docs/contracts/memory-contract.md` | `services/memory-engine/` | Rust unit + integration + isolation tests (10) | VERIFIED |
| REQ-P2-01 | Phase 2 | `docs/contracts/task-contract.md` | `services/autopilot/` | AUTOPILOT lifecycle + recovery tests (14) | VERIFIED |
| REQ-P3-01 | Phase 3 | `docs/decisions/ADR-002-local-model.md` | `services/model_gateway.py` | Gateway + structured output + unavailability tests (8, real Ollama) | VERIFIED |
| REQ-P4-01 | Phase 4 | `docs/contracts/permission-contract.md` | `services/policy_engine.py` | Deny-by-default + cross-tenant + approval tests (9) | VERIFIED |
| REQ-P5-01 | Phase 5 | `docs/contracts/agent-contract.md` | `services/agent_sdk.py`, `agents/*/` | Manifest + capability + isolation tests (7) | VERIFIED |
| REQ-P6-01 | Phase 6 | `docs/architecture/data-ownership.md` | `services/integration_hub.py`, `services/gate_monitor_connector.py` | Connector + idempotency + read-only tests (8) | VERIFIED |
| REQ-P7-01 | Phase 7 | `docs/contracts/api-conventions.md` | `services/web_app.py` | API + E2E journey tests (11, real HTTP) | VERIFIED |
| REQ-P8-01 | Phase 8 | `docs/architecture/deployment-model.md` | `deployment/` | Tenant onboarding + backup/restore + health tests (6) | PARTIAL |
| REQ-HARN-01 | Harness | `docs/autonomous/MASTER_STATE.md` | `scripts/harness.py` | `tests/harness/` (9) | VERIFIED |

## Category roll-up
- **Implemented and verified**: DISC-01, DISC-02, P0–P7, HARN.
- **Implemented but not fully verified / partial**: P8-01 (scaffolding + tests done; live Postgres/Redis provisioning and automated onboarding pending).
- **Blocked**: none.
- **Deferred**: Next.js UI, live Gate Monitor API connector, Postgres-backed stores, Rust policy-gateway mirror.
- **Note**: the harness's live loop re-reads this file (via IMPLEMENTATION_LEDGER) every run and re-verifies PARTIAL rows against the actual suite, so a regressing requirement cannot stay silently VERIFIED.

# UniversityOS Experience & Operations — Environment Audit

Created: 2026-11-28 (IST). This audit is the "first inspect the actual
implementation" step for the Experience & Harness mode. It identifies what
already works (preserve it), what is missing (build it), and what must never
be faked.

## Existing implementation (preserve — do not rebuild)
- **Web API** (`services/web_app.py`): FastAPI, `/api/v1/*`, token sessions,
  tenant isolation, standard error envelope. Working — 11 tests.
- **AUTOPILOT** (`services/autopilot/`): task lifecycle, registry, planner,
  executor. Working — 14 tests.
- **Rust Memory Engine** (`services/memory-engine/`): tenant/scope isolation,
  token budgeting, provenance, dedup. Working — 10 tests.
- **Model Gateway** (`services/model_gateway.py`): real Ollama, bounded,
  graceful unavailability. Working — 8 tests.
- **Policy Engine** (`services/policy_engine.py`): deny-by-default,
  cross-tenant, agent-capability intersection, approval binding. Working — 9 tests.
- **Agent SDK + 5 agents** (`services/agent_sdk.py`, `agents/`): manifest
  validation, capability routing, failure isolation. Working — 7 tests.
- **Integration Hub + Gate Monitor connector** (`services/integration_hub.py`,
  `services/gate_monitor_connector.py`): read-only, bounded retries,
  idempotency. Working — 8 tests.
- **Contracts & Schemas** (`packages/contracts/`): frozen JSON Schema
  2020-12 event envelope + 5 other schemas. Working — 60 tests.

## Missing (this mission builds)
1. **Execution event backbone** — nothing recorded a real, inspectable
   execution trace. → Built: `services/event_bus.py` (durable outbox emitting
   the frozen event envelope) + `services/execution_engine.py` (task→policy→
   memory→model journey, every step recorded).
2. **Command Center / University Workspace UI** — no `apps/web/` existed
   (Phase 7 was API-only). → Built: `apps/web/` (zero-build Node server +
   static hybrid enterprise/futuristic interface reading ONLY real API state).
3. **Quality Harness** — no scenario library / journey runner. → Built:
   `quality/` (20-journey runner + synthetic fixtures + failure injection +
   Playwright browser E2E).
4. **Ops endpoints** — `/events`, `/tasks/{id}/trace`, `/tasks/{id}/replay`,
   `/approvals/{id}/decision`, `/agents/{id}/status`,
   `/command-center/overview`. → Added to `services/web_app.py`.

## Fake or hardcoded dashboard data
- **None found.** The old web API reported real counts only. The new UI is
  built to the same rule: every card carries a source label and shows
  "Data unavailable" (never a fabricated 0) when the source is down.

## Security gaps closed
- Cross-tenant read/trace/approval endpoints all enforce `TENANT_MISMATCH`
  (403) — verified by tests.
- Event payloads carry no secrets and no raw model prompts (asserted by test).
- The UI never authorizes; all authorization is server-side in the policy
  engine.

## Resource constraints
- Web server is a single Node process (zero build, no framework) — well under
  the 150–350 MB web budget. No new observability services added (no
  Temporal/Langfuse/Kafka/vector DB), per the frozen decision.

## Backend/UI mismatches
- Pre-mission: the API had no execution-trace or event endpoints, so a
  Command Center would have had nothing real to show. Post-mission: the UI is
  wired to the real endpoints and reconciles against them (verified by
  Playwright + the 17 new web tests).

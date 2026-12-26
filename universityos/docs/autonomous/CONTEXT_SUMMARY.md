1|# CONTEXT_SUMMARY
2|
3|UniversityOS is built in `/root/universityos` in Autonomous Harness Mode.
4|
5|## Core (all implemented + tested: 149 Python + 10 Rust)
6|- **Discovery**: Debian 13, i7-12700, 15.3 GiB RAM; Ollama on 192.168.1.146:11434 (5 models). Gate Monitor + monitoring are off-limits.
7|- **Model**: `qwen2.5:3b` selected by benchmark (8/8 tasks, 100% JSON validity).
8|- **Phase 0**: 15 docs, 6 JSON Schemas, 6 examples, 60 tests.
9|- **Phase 1**: Rust memory engine (isolation, token budget, provenance, dedup) — 10 tests.
10|- **Phase 2**: Python AUTOPILOT (lifecycle, registry, planner, executor, recovery) — 14 tests.
11|- **Phase 3**: Model gateway (real Ollama, bounded, graceful unavailability) — 8 tests.
12|- **Phase 4**: Policy engine (deny-by-default, cross-tenant, agent intersection, approval) — 9 tests.
13|- **Phase 5**: Agent SDK + 5 agents — 7 tests.
14|- **Phase 6**: Integration hub + Gate Monitor read-only connector — 8 tests.
15|- **Phase 7**: FastAPI web API — 11 tests.
16|- **Phase 8**: Deployment scaffolding + tenant onboarding + backup/restore — 6 tests (PARTIAL: no live Postgres/Redis yet).
17|
18|## Experience & Operations Layer (added this mission)
19|- **Execution event backbone** — `services/event_bus.py`: durable outbox emitting the frozen v1.0 event envelope (at-least-once, idempotent, tenant-scoped, no secrets, OpenTelemetry trace/span keys). 9 tests.
20|- **Real execution engine** — `services/execution_engine.py`: task → policy → memory → model journey, every step recorded; deterministic `MODEL_UNAVAILABLE` fallback. 4 tests.
21|- **Command Center + University Workspace** — `apps/web/`: zero-build Node server + static hybrid enterprise/futuristic UI reading ONLY real `/api/v1` state. 7 new ops endpoints on `web_app.py` (`/events`, `/tasks/{id}/trace`, `/tasks/{id}/replay`, `/approvals/{id}/decision`, `/agents/{id}/status`, `/command-center/overview`). 8 tests.
22|- **Quality Harness** — `quality/`: 20-journey scenario runner + synthetic fixtures + failure injection + failure replay. **20/20 journeys PASS** against the live API. Playwright browser E2E: **7/7 tests pass**.
23|- **Live-verified in a real browser**: overview cards reconcile with the API, the academic journey executes end-to-end with a visible 5-agent trace + 7-event timeline, cross-tenant reads are denied, and "Data unavailable" (never a fabricated 0) when a source is down.
24|
25|## Design decisions (frozen)
26|- No new observability services (no Temporal/Langfuse/Kafka/vector DB).
27|- Operator mode + Hybrid visual design + Continuous testing.
28|- The model is never the sole source of engineering intelligence; deterministic
29|  code owns permissions/state; the local model only does classification/extraction/summarization.
30|
31|## Total
32|164/164 Python + 10/10 Rust tests passing; 20/20 Quality-Harness journeys; 7/7 Playwright browser tests. All real, executed.
33|
34|## What remains (completion milestones, not blockers)
35|- Postgres-backed stores (memory + AUTOPILOT) replacing in-memory.
36|- Live Gate Monitor API connector (replace the deterministic test double).
37|- Automated tenant onboarding + deploy-under-measurement of the new Compose services (gated on user "yes deploy").
38|- The `apps/web` server and Quality Harness run on-demand; no production deploy has occurred.

## ADR-006 (frozen 2026-11-28)
- **Autonomous Agent Control** (bounded): agents plan/delegate/retry within `max_depth` + `max_retries`; consequential acts pause for human approval.
- **Autonomous QA Harness**: `quality/repair/autonomous_repair.py` detects → diagnoses → applies scoped repair → verifies → records evidence.
- **Hybrid Command Center**: 4 new views (Workflow Studio, Quality Lab, Simulation Lab, Incident Center) driven by real backend state.
- **Repair Mode C (Hybrid)**: MacBook for coding + browser tests; Debian for services + Postgres/Redis.

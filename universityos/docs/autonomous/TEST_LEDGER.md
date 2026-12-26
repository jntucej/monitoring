# TEST_LEDGER

| Test Name | Category | Command | Timestamp | Result | Notes |
|---|---|---|---|---|---|
| Model benchmark suite (8 tasks x 5 models) | Model evaluation | `python3 scripts/benchmark_models.py` | 2026-11-28T12:30 IST | PASSED (all 40 inference calls executed) | qwen2.5:3b 8/8; report at docs/implementation/model-capability-report.json |
| Phase 0 contract/security/architecture | Contract + Security | `.venv/bin/python -m pytest tests/contracts tests/security tests/architecture` | 2026-11-28 | PASSED (60/60) | Commit d25e5f2 |
| Phase 1 Rust memory engine | Unit + Integration | `cd services/memory-engine && cargo test` | 2026-11-28 | PASSED (10/10) | Tenant isolation, scope, provenance, budget, dedup, expiration, bounded load |
| Phase 2 AUTOPILOT core | Unit | `.venv/bin/python -m pytest tests/autopilot/test_autopilot.py` | 2026-11-28 | PASSED (14/14) | Lifecycle, terminal states, retries, cancellation, idempotency, recovery |
| Phase 3 model gateway | Integration (real Ollama) | `.venv/bin/python -m pytest tests/autopilot/test_model_gateway.py` | 2026-11-28 | PASSED (8/8) | Real inference against qwen2.5:3b; unavailability + concurrency bounded |
| Phase 4 policy engine | Security | `.venv/bin/python -m pytest tests/security/test_policy_engine.py` | 2026-11-28 | PASSED (9/9) | Deny-by-default, cross-tenant, agent intersection, approval binding |
| Phase 5 agent SDK + 5 agents | Contract + Security | `.venv/bin/python -m pytest tests/agent_sdk` | 2026-11-28 | PASSED (7/7) | Manifest validation, capability routing, failure isolation, policy bypass |
| Phase 6 integration hub | Integration | `.venv/bin/python -m pytest tests/integration` | 2026-11-28 | PASSED (8/8) | Read-only enforcement, bounded retries, idempotency, error isolation |
| Phase 7 web API | End-to-end + Security | `.venv/bin/python -m pytest tests/web` | 2026-11-28 | PASSED (11/11) | Real HTTP layer; auth, tenant isolation, approval, query journey, no secrets |
| Phase 8 deployment isolation + backup | Architecture + Resilience | `.venv/bin/python -m pytest tests/deployment` | 2026-11-28 | PASSED (6/6) | Separate Compose project, no public DB ports, backup/restore demonstrated |
| Harness self-tests | Unit | `.venv/bin/python -m pytest tests/harness` | 2026-11-28 | PASSED (7/7) | State machine, bounded execution, no unbounded recursion |
| **Full Python suite** | All | `.venv/bin/python -m pytest tests -q` | 2026-11-28 | **PASSED (130/130)** | 17.3s total |

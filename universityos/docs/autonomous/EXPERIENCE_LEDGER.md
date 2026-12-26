# EXPERIENCE_LEDGER (Command Center + Quality Harness)

| Item | Status | Files | Tests / Evidence |
|---|---|---|---|
| Execution event backbone (frozen envelope) | VERIFIED | `services/event_bus.py` | `tests/web/test_event_bus.py` (9 tests) — envelope fields, idempotency, tenant isolation, replay, no-secrets, bounded eviction |
| Real execution engine (task→policy→memory→model) | VERIFIED | `services/execution_engine.py` | `tests/web/test_execution_ops.py` — deterministic trace, policy-denial stop, full-step order |
| Web ops endpoints (events/trace/replay/approvals/agent-status/overview) | VERIFIED | `services/web_app.py` | `tests/web/test_execution_ops.py` (8 tests) — real state, tenant isolation, approval flow, synthetic memory note |
| Command Center + University Workspace UI | IMPLEMENTED (browser-verified) | `apps/web/` (server.js + public/) | `quality/browser/e2e/command-center.spec.js` — 7 Playwright tests, all passing; live state rendered in browser |
| Quality Harness (20-journey scenario runner + fixtures + failure injection + replay) | VERIFIED | `quality/quality_harness.py`, `quality/journeys/*.json`, `quality/chaos/` | `quality/quality_harness.py` run → **20/20 journeys PASS** against the live API; report at `quality/reports/last-run.json` |
| Playwright browser E2E | VERIFIED | `quality/browser/e2e/`, `playwright.config.js` | 7/7 tests pass (auth, reconciliation, security, journey, events, screenshot) |
| Synthetic university fixtures | VERIFIED | `quality/fixtures/`, `services/web_app.py::_SYNTHETIC_MEMORY` | Clearly-marked SYNTHETIC; never passed off as real JNTUHCEJ data |

## Notes
- No new observability services were introduced (frozen 8 GB decision).
- The UI shows "Data unavailable" (never a fabricated 0) when a source is down.
- Failure replay re-derives outcomes without re-executing external side effects.

# NEXT_ACTIONS

All core phases (0-8) plus the Experience & Operations layer are implemented and tested
(149/149 Python, 10/10 Rust; 20/20 Quality-Harness journeys; 7/7 Playwright browser tests).

## To make the Experience layer fully operational (in order)
1. **Postgres-backed stores**: wire the Postgres `MemoryStore` + AUTOPILOT task/event store
   (replace the in-memory reference stores). Isolated containers only — never the Gate Monitor DB.
2. **Live Gate Monitor connector**: replace the deterministic test double with a read-only HTTP
   connector to the real API via scoped credentials (Gate Monitor stays untouched otherwise).
3. **Automated tenant onboarding**: turn the documented procedure into an idempotent workflow.
4. **Deploy-under-measurement**: stand up the isolated `universityos` Compose project (web,
   AUTOPILOT, worker, Postgres, Redis, Ollama) and record actual resource consumption before
   enabling model inference alongside Gate Monitor. **Held for explicit user "yes deploy".**

## Run the live demo (on-demand, reversible)
```
cd /root/universityos/services && ../.venv/bin/python -m uvicorn web_app:app --host 127.0.0.1 --port 3000
cd /root/universityos/apps/web && node server.js          # Command Center on :3010
.venv/bin/python quality/quality_harness.py               # 20-journey run
npx playwright test                                        # browser E2E
```

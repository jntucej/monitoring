# Testing Strategy

## Test Types
1. **Unit Tests** — Individual functions (vitest)
2. **Integration Tests** — API endpoints (vitest + supertest)
3. **E2E Tests** — Playwright (critical user flows)
4. **Security Tests** — Manual + automated (npm audit, gitleaks)
5. **Load Tests** — `load-test.js` (k6)

## Coverage Targets
- Unit: 80%+ (per TDD workflow)
- Integration: critical APIs (anomalies, muster, presence)
- E2E: login, presence dashboard, muster flow, anomaly action

## Commands
```bash
npm test                    # all tests
npm run test:unit     # scripts/run_system_tests.ts
npm run test:e2e            # playwright test
npm run test:visual   # visual regression (playwright --update-snapshots)
npm run test:ci             # full CI gate (check scripts + typecheck)
```

## Test Results (from repo)
- `test-results/` — Playwright results
- `security-test-results.json` — security scan results
- `playwright-report/` — E2E HTML report

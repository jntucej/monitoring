# Test Ledger — Identity SSO integration

| Test | Category | Command | Result | Timestamp |
|---|---|---|---|---|
| tsc clean (identity files) | static | `npx tsc --noEmit` | PASS (0 identity errors) | today |
| next build | build | `npx next build` | PASS (compiled, 1497 pages, all /identity routes) | today |
| maplibre-gl install | dep | `npm install maplibre-gl@^6.20.0` | PASS (was missing; pre-existing gap) | today |
| SSO matching service 22 cases | unit | `npx vitest run tests/unit/identity-sso-matching.test.ts` | **PASS 22/22** (2026-12-15) | `tests/unit/identity-sso-matching.test.ts` |
| Migration probe (FK + UNIQUE + idempotent + RLS) | integration | `pg_dump gate_monitor` → `sso_probe`; apply `20271230000007` | **PASS** (dup Google sub rejected `uq_extid_provider_subject`; re-run clean; RLS ON; live `users`=1588/`student_details`=1526 unchanged) | isolated `sso_probe` clone |

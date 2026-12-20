# Integration Tests — what covers the integration surface (read-only inventory)

**Status:** The integration *contracts* are covered by unit/integration/E2E tests, but no external-vendor integration test suite (HRMS/LMS/SMS live) was found. No live endpoints were contacted during discovery.

## Test locations
- Unit: `tests/unit/` — 84 `*.test.ts` files (Vitest). Includes `agent-manifests-seed.test.ts`, `csrf-coverage-gate.test.ts`, `api-chain-u7.test.ts`, `confirmation-chain-guard.test.ts`, `entity-access.test.ts`.
  - source: `ls tests/unit`; confidence HIGH.
- Sentinel endpoints: `tests/unit/sentinel-endpoints.test.ts` (integration; **skips when no DB**).
  - source: file listing; `integrated-university-platform/18_IMPLEMENTATION_STATUS.md`; confidence HIGH.
- E2E: `tests/*.spec.ts` — 35 Playwright specs (ui-smoke, ui-all-roles, scan-workflow, pass-approval, principal-*, role-ux, …).
  - source: `ls tests/*.spec.ts`; confidence HIGH.
- Gate test suites: `tests/gate/{auth,coverage,e2e,helpers,integration,lib}` with jest configs.
  - source: `ls tests/gate`; confidence HIGH. "gate tests 307/307 pass" self-reported in `PRODUCT.md` §Constraints.
- CI gates: `ci.yml` (typecheck + Jest w/ Postgres + Playwright @smoke), `database.yml` (migration replay + RLS + audit + role-scoping on ephemeral PG), `security.yml` (gitleaks + trivy + image scans).
  - source: `.github/workflows/*`; confidence HIGH.

## Coverage of specific integrations
| Integration | Test evidence | Status |
|---|---|---|
| Identity SSO | `tests/unit/identity*.test.ts`? — NOT confirmed present; identity-plan.md Phase 5 planned "Vitest: event bus, services, schema validation, a couple of API routes" | PARTIAL |
| Rate limiting / auth chain | `tests/unit/api-chain-u7.test.ts`, `csrf-coverage-gate.test.ts` | VERIFIED (code gate) |
| RLS / entity scoping | `tests/gate/` + `database.yml` role-scoping job; `check-role-scoping.sh` (currently RED per PRODUCTION-STACK §13.10) | PARTIAL |
| Sentinel sweep | `tests/unit/sentinel-endpoints.test.ts` (skips without DB) | PARTIAL (unverified until deploy) |
| Outbox relay | `tests/unit/` outbox tests? — `src/lib/kernel/outbox.ts` "already exists" per gap report | PARTIAL |
| External HRMS/SMS/LMS | No vendor-mock test found | UNKNOWN |

## Mock servers / fixtures
- `tests/fixtures/` directory exists (fixtures for Playwright).
  - source: `ls tests`; confidence HIGH.
- Identity mock-data: `src/lib/identity/mock-data.ts` — deterministic seed (30 users, 8 sessions, providers, roles, imports); `src/lib/identity/scenarios.ts` — 12 mock scenarios.
  - source: `docs/identity/README.md` §2 layer boundaries; confidence HIGH. Status MOCK.

## No live integration test
- No test contacts a real HRMS/LMS/SMS/S3/Keycloak tenant. `provisioning/sync` is "an honest mock no-op directory sync panel" (`docs/identity/README.md` §1).
  - confidence HIGH.

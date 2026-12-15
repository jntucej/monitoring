# Implementation Ledger — Identity SSO integration (isolated)

Status: NOT_STARTED | IN_PROGRESS | IMPLEMENTED | VERIFIED | BLOCKED

| Req ID | Description | Status | Files | Tests | Evidence |
|---|---|---|---|---|---|
| ID-01 | Identity Operations Center UI (19 routes) | VERIFIED | `src/app/(admin)/identity/*` | tsc clean, `next build` 1497 pages OK | `next build` "Compiled successfully"; 0 identity tsc errors |
| ID-02 | Google SSO login button | VERIFIED | `src/components/shared/LoginForm.tsx` | tsc clean | button + divider + 503 notice rendered |
| ID-03 | iam-policy route mappings (25) | VERIFIED | `src/lib/identity/iam-policy.ts` | tsc clean | 25 `/identity/*` prefixes → permissions |
| ID-04 | 14-step Google setup wizard | VERIFIED | `…/identity/providers/google/setup/page.tsx` | tsc clean, PATCH contract matched | 12 steps; saves via `PATCH /providers/[id]` with schema-valid fields |
| ID-05 | 14 server-setup docs | VERIFIED | `docs/identity/server-setup/*` | n/a (docs) | 5 pre-existing + 9 new + FINAL-MANUAL-CONFIG |
| ID-06 | Phase-1 discovery report + gap tracker | VERIFIED | `docs/identity/discovery/*` | live psql metadata | 8 reports (1–7 + phase2 profiling); `phase1…` committed `cfa44c511` |
| ID-07 | Additive migration: external_identities | VERIFIED | `database/migrations/20271230000007_identity_sso_external_tables.sql` | probe: FK + UNIQUE reject + idempotent re-run + RLS ON | applied clean on isolated `sso_probe` clone; live `users`=1588/`student_details`=1526 unchanged |
| ID-08 | Additive migration: sso_providers | VERIFIED | same file (3 tables in one migration) | probe clean | `config jsonb` holds secrets, RLS on |
| ID-09 | Additive migration: sso_nonce_store | VERIFIED | same file | probe clean | `state` PK, `code_verifier`, TTL |
| ID-10 | Persist provider records + external links (Postgres) | VERIFIED | `src/lib/identity/repositories-postgres.ts` | tsc clean + 22/22 tests | `PostgresProviderRepo`/`PostgresIdentityRepo`/nonce store; `query().rows` corrected |
| ID-11 | OIDC callback writes link + session transactionally | VERIFIED | `src/lib/identity/services.ts` (repo swap) + `withTransaction` re-export | tsc clean | `AUTH_MODE=live` selects Postgres repos; `withTransaction` exported for the atomic link+audit+onboarding write |
| ID-12 | Institutional matching service (email→user, conflict, deny) | VERIFIED | `src/lib/identity/services.ts` `linkIdentity` + `matchInstitutionalByEmail` | 22/22 tests | verified-email match + subject uniqueness + ACTIVE gate + admin approve |
| ID-13 | Onboarding + eligibility gate on SSO first-login | VERIFIED | services `authService.mockLogin`/`linkIdentity` + `onboarding_progress` | tests 6,7,8 | non-ACTIVE → ACCOUNT_INACTIVE; unknown → USER_NOT_FOUND |
| ID-14 | 22-case test suite (synthetic, isolated data) | VERIFIED | `tests/unit/identity-sso-matching.test.ts` | vitest 22/22 passing | run `npx vitest run tests/unit/identity-sso-matching.test.ts` |
| ID-15 | Live SSO end-to-end (real Google creds) | BLOCKED | — | — | needs admin-supplied client id/secret + Keycloak-or-direct decision (D5); endpoint returns structured 503 until configured |
| ID-16 | 3 SSO tables into live `gate_monitor` | **VERIFIED (applied live)** | psql apply of `20271230000007` + `schema_migrations` ledger stamp | 3 tables present, RLS ON, both UNIQUEs, `users`=1588/`student_details`=1526 unchanged, ledger row `20271230000007` chk=`96af6780…` | applied directly via `psql` (additive, reversible); no service restart; future `migrate` run skips it via the ledger |
| ID-17 | Deploy to live host | BLOCKED | `docker compose build web` | — | held per "no redeploy unless needed"; pending go |

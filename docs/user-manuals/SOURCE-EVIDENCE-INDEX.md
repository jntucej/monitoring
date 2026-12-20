# Source Evidence Index

Audit trail: each reconciled role-model claim → the exact source that proves
it. Generated 2026-12-18, HEAD `c2cae7931`. Evidence was re-verified against
the live cejtest cluster (not assumed from the 2026-12-17 manifest).

## Role keys & registry

| Claim | Evidence |
|---|---|
| 41 role keys in code | `src/lib/roles.ts` `ROLES` object (41 entries; T0 added `eb883c45c`, learner added `4de410638`) |
| Live CHECK has 40 valid values, no `warden`, has `learner` | `users_role_check` rebuilt by `database/migrations/20280102000001_role_registry_final_end_state.sql`; verified live via `scripts/apply-role-registry-end-state.sh` (PASS block) |
| `config_roles_registry` = 40 rows, 39 active + `warden` inactive | live `SELECT code,is_active FROM config_roles_registry` (verified 2026-12-18) |
| 0 users hold `role='warden'` | live `SELECT count(*) FROM users WHERE role='warden'` → 0 |
| `warden` removed 2026-11 | `database/migrations/20261125000001_warden_principal_consolidation.sql` + `src/lib/roles.ts` comment |
| `hostel` inert alias (no code reads `ROLES.HOSTEL`) | `grep -rn "ROLES.HOSTEL" src/` → 0 matches (2026-12-18) |
| Grant surface includes all 10 T0 + learner | `src/app/api/admin/users/[id]/roles/route.ts` `ALL_ROLES` (lines ~10-22) |
| Two-person governance quorum | migration `20270206000002` (governance_matrix `step_up_quorum`) |

## parent / guardian

| Claim | Evidence |
|---|---|
| `parent` reuses `GUARDIAN_CONFIG` presentation-only | `src/config/roles/parent.ts` (`export const PARENT_CONFIG = { ...GUARDIAN_CONFIG, id:"parent" }`) |
| No permission expansion from reuse; grants per-user | `src/middleware/authorization.ts` `withAuthorization(handler,{requiredRole|requiredPermission})`; `docs/…/RBAC.md` Parent note |
| Family record scope = own children | `student_details.guardian_id`; `getLinkedPersons` (family-scope) |

## T0 committees (PARTIAL)

| Claim | Evidence |
|---|---|
| Registered & grantable, no dedicated console | migration `20271207000001_add_statutory_committee_roles.sql`; `ALL_ROLES` includes all 10; no `/council/*` etc. pages |
| No existing surface becomes more permissive | `src/lib/roles.ts` T0 comment ("additive — no existing surface becomes more permissive") |

## learner

| Claim | Evidence |
|---|---|
| `learner` is a real ACTIVE view-only role | `src/lib/roles.ts` line 23 (`LEARNER: "learner"`), `src/config/roles/learner.ts` caps, migration `20280102000001` registry row |
| Caps are UX-kind (fail-open), not authz proof | `src/config/roles/learner.ts` `kind:"ux"` entries; authoritative boundary is `withAuthorization` |
| Seed-list "Read-only learner" resolved | `07-gaps/open-questions.md` #1 → implemented; `read_only_learner.yaml` reconciled 2026-12-18 |

## chief_warden context

| Claim | Evidence |
|---|---|
| `chief_warden` is a role context on `principal` | `product-delivery-roles/01-roles/chief_warden.yaml`; audit `role_context='chief_warden'`; `docs/roles/_overview.md` |
| Activation path not traced this pass | labelled `UNVERIFIED` (see DECISIONS-REQUIRED) |

## Examinations

| Claim | Evidence |
|---|---|
| `exam_branch`/`exam_superintendent`/`oie` have dedicated consoles | `src/app/exam-branch/*` (13 pages), `src/app/superintendent/*` (6 pages) |
| `controller_examinations` + 3 `addl_controller_*` are API-only (no console) | `docs/roles/_overview.md` DB-only note; no matching `src/app/*` console dirs |

## SSO / identity (MOCK)

| Claim | Evidence |
|---|---|
| SSO is MOCK/PROTOTYPE, AUTH_MODE=*** `keycloak_user_index` + `sso_providers` = 0 rows | `docs/identity/README.md` §1; `docs/identity/keycloak-institutional-onboarding.md`; live table check |
| `verifyIdToken` decode-only gap — **resolved**: Google callback now verifies via JWKS + issuer pin (`src/app/api/v1/identity/auth/oidc/callback/route.ts` lines 183-217); Keycloak via `verifyKeycloakIdToken` (`src/lib/identity/keycloak-oidc.ts`) | `tests/unit/keycloak-oidc.test.ts` + `tests/unit/google-sso.test.ts` (102/102 pass) |
| `WEBAUTHN_RP_ID` mismatch (`monitor.cej.in` vs live `campus.ucej.in`) | `.env.example` vs `docs/PRODUCTION-STACK.md` §1/§7 |

## LLM / Ollama (broken on server)

| Claim | Evidence |
|---|---|
| Model runtime cannot reach Ollama (stale bind alias; llm-proxy → removed port) | `integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §1; `docs/agents-models-workflows.md` §4 |

## Migrations applied on this cluster

`schema_migrations` (403 rows applied) includes `20271207000001` (T0) and
`20280102000001` (final end-state) after running
`scripts/apply-role-registry-end-state.sh`. The 5 pre-existing test failures
(`csrf-coverage-gate`, `s3-offsite-u10`) are unrelated to the role model and
were already red before this session.

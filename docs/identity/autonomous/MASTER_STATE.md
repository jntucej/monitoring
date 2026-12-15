# MASTER_STATE — College Monitoring: Google SSO / Institutional Identity Integration

ISOLATED from the UniversityOS/AUTOPILOT harness in `docs/autonomous/` (different
project). Execution rule 12: keep the two separate.

## Project identity
- Repo: `/root/monitoring` (branch `main`, **local commits only — NO PUSH**).
- Live host: `/opt/monitoring/compose` (Docker Compose, single-host).
- App: Next.js 16 + React 19 + PostgreSQL (`gate_monitor`, container `postgres`).
- The 22 Python files in repo are standalone utilities, NOT the institutional-data backend.

## Frozen architecture (decided)
- `users` = single authoritative account table (1,588 rows). Students/faculty/staff are rows differentiated by `role` + 1:1 extension tables.
- Academic extension: `student_details` (1,526 rows, `user_id` FK→`users.id`). Staff: `staff_profiles`/`employee_details` (empty/1).
- RBAC source: `users.role` + `user_roles` + `config_roles_registry` + `role_route_guard`, enforced by `src/lib/authContext.ts`. `rbac_roles`/`rbac_capabilities` are empty/unused.
- Authoritative login email = `users.email` (UNIQUE, 1,588 populated; 1,518 Gmail, 0 dups). `student_details.email` is a drifted duplicate (3 orphans) — NOT a matching key.
- SSO matching key = `lower(users.email)`. Permanent external key = Google `sub` in `external_identities`.
- **Keycloak is NOT deployed on this host.** The live path is the app's own OIDC callback (`/api/v1/identity/auth/oidc/callback`).
- Identity layer (`src/lib/identity`): in-memory foundation (`AUTH_MODE=*** When `AUTH_MODE=*** provider + external-identity + nonce repos are Postgres-backed (`repositories-postgres.ts`, `services.ts` repo swap).

## Completion status (separated, honest)
- **Implemented + verified (clean tsc, `next build` OK, 22/22 tests):**
  - Identity Operations Center UI — 19 admin routes under `/identity/*`
    (incl. the 12-step Google setup wizard, diagnostics, keycloak/oidc,
    conflicts, access-requests, recovery, configuration-history) + pre-existing
    users/roles/sessions/audit. "Sign in with Google" button in `LoginForm.tsx`.
    `iam-policy.ts` maps 25 route prefixes.
  - **Phase 3 additive persistence:** migration
    `20271230000007_identity_sso_external_tables.sql` (3 new RLS tables:
    `external_identities`, `sso_providers`, `sso_nonce_store`) — validated on an
    isolated `sso_probe` clone (FK OK, duplicate-Google-subject rejected,
    idempotent re-run, RLS ON, live `users`=1,588/`student_details`=1,526
    unchanged).
  - **Postgres repos + service wiring:** `repositories-postgres.ts`
    (`PostgresProviderRepo`/`PostgresIdentityRepo`/nonce store, `.rows`
    corrected) + `services.ts` repo swap under `AUTH_MODE=*** +
    `withTransaction` re-export for the atomic link+audit+onboarding write.
  - **22-case test suite:** `tests/unit/identity-sso-matching.test.ts`
    (email match, case/trim, deny-unknown, ACTIVE/PENDING/INACTIVE gate,
    verified-email mismatch, duplicate-subject conflict, idempotent re-link,
    cross-provider subject, unlink, suspend/activate, import validation,
    dashboard counts) — all passing.
- **Implemented, not deployed to live host:** all of the above (repo only).
- **Docs:** 8 discovery reports (`docs/identity/discovery/1..7 + phase2`),
  14 server-setup docs + FINAL-MANUAL-CONFIG, plus the autonomous harness.
- **BLOCKED on external decision/data (not coding):**
  - D5: direct-app Google OIDC vs. deploy Keycloak (owner decides).
  - Real Google client id/secret (owner supplies) → SSO endpoint 503 by design until then.
- **APPLIED LIVE (additive, reversible, no restart):** the 3 SSO tables
  (`external_identities`, `sso_providers`, `sso_nonce_store`) are now in live
  `gate_monitor` via `psql` + a `schema_migrations` ledger stamp (chk
  `96af6780…`). RLS ON, both UNIQUEs present, `users`=1588 /
  `student_details`=1526 unchanged. The future `migrate` run will skip it.
- **Known limitation:** in-memory user/session/role/audit repos remain the
  test foundation; their Postgres counterparts are a later milestone. No real
  Google creds → simulated diagnostics.
- **External blocker:** `campus.ucej.in` public edge 404 until Cloudflare
  tunnel ingress wired (dashboard action).

## Active git
- Branch `main`. All local. Do NOT `git push`.

## Hard rules
1. No push, local commits only. No redeploy unless needed to test.
2. No production data loss; no destructive migration; no credential rotation without approval.
3. Additive DB schema only; `users`/`student_details`/academic fields never mutated by auth.
4. Every "VERIFIED" needs real executed evidence.
5. Keep live `gate_web`/`gate_postgres`/`gate_redis`/`gate_caddy` untouched.

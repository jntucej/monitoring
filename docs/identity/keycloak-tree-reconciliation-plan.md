# Architecture B reconciliation plan — /root/monitoring ↔ /opt/monitoring/compose

Date: 2026-12-15. Status: PLAN ONLY. Nothing below was executed in this pass.
Live gate unchanged: AUTH_MODE=mock, sso_providers has 0 rows, KC users 0.

## 1. Verified topology

| Tree | Git | HEAD | Role |
|---|---|---|---|
| `/root/monitoring` | repo, `main...origin/main [ahead 9]` | `46e4a69d7` | Build source (has B code, `.next` from Dec 15 07:52 UTC build) |
| `/opt/monitoring/compose` | repo (separate checkout, same remote `jntucej/monitoring`) | `e77bb6c8e` | **Deployed tree** — `gate_web`/`gate_keycloak` labels: `project.config_files=/opt/monitoring/compose/docker-compose.yml`, `working_dir=/opt/monitoring/compose` |

- `e77bb6c8e` (opt HEAD) **is an ancestor** of root HEAD. Root is exactly
  9 commits ahead: `a28aeffac, cfa44c511, ec3396402, 6810af0ab, 5bb891428,
  547f96b17, 6621250d5, 47eedc8dc, 46e4a69d7`. No divergent history to merge —
  this is a fast-forward situation, plus opt-local dirty files.
- Both trees share origin `git@github.com:jntucej/monitoring.git`.
  Neither is pushed (`ahead 9` / opt at ancestor). Push is a separate owner call.

## 2. Opt-local dirty state (11 entries — must resolve BEFORE fast-forward)

`git -C /opt/monitoring/compose status --short`:

```
 M database/migrations/20270205000064_admin_steward_contract.sql
 M database/migrations/20270206000002_universal_governance_actions.sql
 M database/migrations/20271225000003_shifts.sql
 M database/migrations/20271225000011_branch_regulation_bindings.sql
 M docker-compose.yml            (KC services added locally, unpinned :26.3)
 M src/app/api/parent/now/route.ts
?? database/migrations/20271221000099_ensure_bootstrap_sentinels.sql
?? database/migrations/20271230000007_identity_sso_external_tables.sql
?? database/migrations/20271230000008_keycloak_user_index.sql
?? scripts/bootstrap-keycloak.sh
?? scripts/gate-set-mode.sh
```

Root already contains 000007/000008 (tracked). Root's commit `a28aeffac`
also touches parent/now. So most opt dirty files likely collide with the
incoming 9 commits — a blind `git pull`/merge in opt will conflict.
Root dirty (unrelated, do not sweep in): `package.json`/`package-lock.json`
(maplibre-gl bump).

## 3. Files the deployed tree is missing from the B commit (46e4a69d7)

Present in opt but **stale** versions (callback, logout, LoginForm,
docker-compose.yml exist but pre-B-hardening):
`src/app/api/v1/identity/auth/logout/route.ts`,
`src/app/api/v1/identity/auth/oidc/callback/route.ts`,
`src/components/shared/LoginForm.tsx`, `docker-compose.yml`.

**Missing entirely in opt:**
`src/lib/identity/keycloak-oidc.ts`, `src/lib/identity/keycloak-resolver.ts`,
`src/lib/identity/repositories-postgres.ts`,
`src/app/api/v1/identity/auth/sso/keycloak/route.ts`,
`docs/identity/keycloak-architecture-b-prelive-report-2026-12-15.md`.

Confirmed live: `GET /api/v1/identity/auth/sso/keycloak` inside `gate_web`
returns **404** (deployed image predates the route).

## 4. Root compose vs opt compose (KC block)

Opt (running): floating `quay.io/keycloak/keycloak:26.3`,
`postgres:16-alpine`, legacy `KEYCLOAK_ADMIN*` env, no healthcheck,
no caps. Root (committed 47eedc8dc + 46e4a69d7): digest-pinned images,
`--proxy-headers=xforwarded`, `KC_BOOTSTRAP_ADMIN_*`, mem limits,
`cap_drop: [ALL]`, `no-new-privileges`, 9000 healthcheck, `KC_HOSTNAME`
deliberately unset. Adopting root compose means **recreating only**
`gate_keycloak` + `gate_keycloak_postgres` — their data lives in
`compose_keycloak_data`/`compose_keycloak_pgdata` volumes, which survive
a recreate. `gate_web` need not restart for the compose swap alone.

## 5. Reconciliation sequence (owner-approved, one step at a time)

1. **Backup opt dirty tree**: `git -C /opt/monitoring/compose stash push -u`
   (named stash) or a tarball; record `git diff` stat. Nothing deleted.
2. **Decide the 4 modified migrations + bootstrap script**: root may already
   carry equivalent content (000007/000008 present). Diff each; keep opt
   versions only where root lacks them. `keycloak_user_index` (000008)
   stays inert per owner decision #4 — do not drop without approval.
3. **Fast-forward opt**: `git -C /opt/monitoring/compose merge --ff-only
   46e4a69d7` (or fetch root HEAD). Resolve conflicts from step 2 first.
4. **Adopt hardened compose KC block** from root (digest pins etc.).
   `docker compose config` validate in opt dir before any recreate.
5. **Recreate KC only**: `docker compose up -d --no-deps --force-recreate
   keycloak keycloak-postgres`. Verify realm `college`, client, Google IdP
   survived (they live in the KC Postgres volume).
6. **Rebuild/redeploy web** from the reconciled tree (separate approval —
   this changes production `gate_web`). Until then `AUTH_MODE=mock` and
   0-row `sso_providers` keep the gate closed; the new image must still
   ship with mock/no provider row.
7. Push root `main` (ahead 9) when owner approves; opt then tracks origin.

## 6. Explicitly NOT done here

No rebuild, no redeploy, no container restart, no provider-row insert,
no AUTH_MODE change, no KC user provisioning apply, no DNS/tunnel change,
no Google secret rotation (owner-action, server-side only).

# GATE MONITOR VERIFICATION — SINGLE-RESTART CONTEXT
Last updated: 2026-12-11 (extended: D-P1-08 fixed, D-P1-01 re-scoped + runbook, D-P2-07 mitigated).
Repo: /Users/akarsh/monitoring (branch: main). Working tree CLEAN.
Mission: full evidence-driven verification of the existing Gate Monitor project (local Mac only).
13 commits made this session (all committed + clean tree; 0 typecheck errors; 601 regression tests green).

## ONE-COMMAND RESUME
   cd /Users/akarsh/monitoring
   colima start --memory 4 --cpu 2   # (skip if running)
   docker compose up -d postgres redis
   # STABLE verification path (the prod build does NOT flake; the dev Turbopack runtime does — D-P2-07):
   NODE_OPTIONS="--max-old-space-size=8192" npx next build
   KIOSK_SESSION_REQUIRE_PIN=true NODE_ENV=production node .next/standalone/server.js   # :3000
   # re-seed role users with the app's own hashPassword (UMD seed is cross-compatible but the
   # dev runtime is flaky; prod runtime is stable):
   node -e "require('./node_modules/bcryptjs/umd/index.js').hash('123',10).then(h=>process.stdout.write(h))"
   # -> UPDATE users SET password_hash='<h>' WHERE role IS NOT NULL AND email NOT LIKE '%syn%';
   # -> DELETE FROM login_attempts; DELETE FROM rate_limit_buckets;  redis FLUSHALL
   curl -s -X POST http://127.0.0.1:3000/api/auth/login -H "Content-Type: application/json" \
        -d '{"login":"admin@jntucej.ac.in","password":"123"}'

## CURRENT STATE (final, this session)
- Working tree CLEAN (13 commits this session; last: `6541ba3b` D-P1-08 fix). 0 typecheck errors;
  601 regression tests green (`npx vitest run tests/unit tests/ai`).
- colima VM: 4GB / 2 CPU. gate_postgres healthy (436 tables; 152 schema_migrations rows + 2
  test-applied this session: mess_add_vendor_column + sms_queue_and_templates [D-P1-08-fixed]).
  gate_redis running.
- All P1/P2/P3 CODE defects RESOLVED + committed:
  - D-P1-06 gate/devices scan_type 500 → fixed + live-verified (200)
  - D-P1-07 login INVALID_CREDENTIALS → root-caused (cross-instance bcrypt) + re-hash fix
  - D-P2-06 students unbounded → fixed + live-verified (total:2902 pagination)
  - D-P3-01 mobile login-form fold → fixed (3 CSS compaction changes; the "below-fold" reading
    was a CDP dvh emulation artifact; form natural height 257px < 844px)
  - D-P1-08 sms_queue_and_templates missing notification_id prerequisite → FIXED + verified
    (self-contained ADD COLUMN IF NOT EXISTS; re-applies idempotently)
- D-P2-07 (dev Turbopack bcryptjs flake): root-caused (process-level per-request flake, not
  HMR-only / not cross-entry-point / not admin-specific) + mitigated (verifyPassword
  compareSync cross-check `c107786e`). PROD runtime unaffected → use the prod build for
  verification. A true fix needs a Turbopack upgrade or inline bundling (breaks seeding).
- 28/28 roles login OK + RBAC (student→admin=403, →own=200) + scoped APIs verified on the prod
  runtime. Synthetic bulk data committed (3013 students / 3000 gate events / 4 devices / 400
  movement logs; 111 suspended, 156 debarred, 230 FAULT events, 10 depts).

## DEFECT REGISTER (final)
| ID | Sev | State |
|---|---|---|
| D-P1-06, D-P1-07, D-P1-08, D-P2-06, D-P3-01 | P1/P2/P3 | RESOLVED + committed |
| D-P2-07 (dev login flake) | P2 | Root-caused + mitigated; prod unaffected |
| D-P1-01 (pgcrypto baseline) | P1 | OWNER-SCOPE — colima `pg_read_file` hard-disabled; runbook + 3 paths |

## D-P1-01 OWNER-SCOPE (the only open item)
- 192 forward migrations unapplied (runner skips 8 `.down.sql` rollbacks). Blocked by
  migration #1 (`baseline_extensions`: pgcrypto+pg_trgm+uuid-ossp) — `pg_read_file` is
  hard-disabled in the colima VM (even the `postgres` superuser is denied; a VM-level
  restriction, not a fixable role grant). Cascade-blocks all 192.
- Only 2 originally flagged "pgcrypto-dependent" use pgcrypto; both actually use only
  `md5()` (PG CORE, no extension needed). `mess_add_vendor_column` applied cleanly;
  `sms_queue_and_templates` had the D-P1-08 bug (now fixed).
- 3 owner paths (runbook: `08-defects/d-p1-01-owner-review-runbook.md`):
  A) apply on a standard non-Supabase-hook Postgres [RECOMMENDED],
  B) reconfigure the colima VM to allow pg_read_file, C) pre-bake the extensions into the image.
- Risk split of the 192: ~151 low-risk (CREATE/ADD, bulk-safe) + ~39 risky (DROP/ALTER/TRUNCATE)
  + 2 (now resolvable). Owner reviews the ~39 destructive ones line-by-line.

## PHASE STATUS (10-phase mission)
1. DISCOVERY — DONE. 7 inventories in artifacts/gate-monitor-audit/01-discovery/ (1108 api endpoints, 645 pages, ~25 roles, 341 migrations).
2. FEATURE REGISTRY — DONE. artifacts/gate-monitor-audit/02-features/feature-registry.csv (137 module-features).
3. ENVIRONMENT — DONE. Local stack up (colima+postgres+redis+rust gate-core :3011+web :3000). env-report + services-health written in 02-environment/.
4. MIGRATIONS — 246 of 287 safe unapplied applied (schema_migrations 41→152). 40 hard-fails = documented risky/destructive (pgcrypto baseline, GUC app-role, view-locked, RLS hardening) — owner review.
5. SYNTHETIC DATA — DONE. seed-dev-dataset.sql applied (13 students, occupancy, attendance). /api/admin/presence returns populated data.
6. ROLE TESTING — top-3 (admin/sysadmin/principal) logins + RBAC verified (admin 200, principal 403 on admin-endpoints = correct). ~22 other roles pending.
7. FEATURE/ENDPOINT — module-root sweep done (200/404/405/500/501 classified); 3 previously-500 endpoints fixed by migrations. 12/12 analytics/traffic route tests pass.
8. UI VISUAL — PARTIAL. Screenshots captured: 07-ui-evidence/login/login-page-desktop.png, dashboards/admin-overview-desktop.png, production-container/{home-page,login-page}.png. Still need: sysadmin + principal dashboards, role pages, empty/error states, mobile views.
9. INTEGRATION — PARTIAL. synthetic→DB→API→response proven (presence).
10. REPAIR/REPORT — defect register at 08-defects/defect-register.md (11 findings: P0-01/02, P1-01/04, P2-01/02/03, P3-01/02, etc.). 4 fixed (home @react-aria/utils, 2500-migration 500s, 5 dead-route build break, colima OOM). Final report at 09-final-report/ (draft).

## KNOWN DEFECTS (see 08-defects/defect-register.md)
- P0-01 (FIXED): @react-aria/utils missing → home 500. `npm install`.
- P0-02 (FIXED): 5 empty route files broke `next build` → honest 501 stubs.
- P1-01 (OPEN): migrate.ts runner blocked on pgcrypto baseline (colima pg_read_file) — 40 migrations can't apply; owner review.
- P1-04 (OPEN, local-env only): production container's pg-pool can't auth gate_app over colima bridge (scram). NOT a code defect — direct pg Client connects; production compose network resolves it. Local md5 pg_hba bridge rule added.
- P2-01/02/03, P3-01/02: documented, lower severity.

## NEXT ACTIONS ON RESUME (in priority order)
1. `npm run dev` (cold compile ~3-5 min) → confirm :3000 health 200.
2. Phase 8: capture remaining role dashboards (sysadmin, principal) + role pages + empty/error states + mobile via browser_exec (session-injection login, NOT form-login — CAPTCHA blocks form submit).
3. Phase 10: finalize 09-final-report/ (fill 12-verification-matrix.csv + 13-final-report.md) and run the 16-item closing checklist in orchestrator-mission.md.
4. Decision needed from owner: (a) commit the 5 honest 501 stubs + @react-aria/utils? (b) owner-review the 40 risky migrations? (c) keep colima at 4GB or shrink further / stop it?

## KEY COMMANDS (copy-paste ready)
- colima: `colima list` / `colima stop` / `colima start --memory 4 --cpu 2`
- stack: `docker compose up -d postgres redis` / `docker ps`
- web: `NODE_OPTIONS="--max-old-space-size=4096" npm run dev` (health->healthy in ~4s; DB pool connects)
- login (field is `login`, NOT `username`; pw `123`; MFA off locally):
  `curl -s -X POST http://127.0.0.1:3000/api/auth/login -H "Content-Type: application/json" -d '{"login":"admin@jntucej.ac.in","password":"123"}'`
- DB-backed: `curl -s http://127.0.0.1:3000/api/admin/presence -H "Authorization: Bearer $TOKEN"`
- psql: `docker exec -it gate_postgres psql -U postgres -d gate_monitor`
- evidence: `find artifacts/gate-monitor-audit -type f | sort`

## WORKING LOCAL DB CONFIG (re-seeded this session, all local-only / reversible)
- `postgres` user pw = `gate_local_pw` (matches `.env POSTGRES_PASSWORD`)
- `.env DATABASE_URL=postgres://postgres:gate_local_pw@127.0.0.1:5432/gate_monitor` (127.0.0.1, not localhost)
- `gate_postgres` `pg_hba`: added `host all all 172.18.0.0/16 trust` + `172.16.0.0/12 trust` (colima bridge) → pg Pool connects (P1-04 local fix)
- `src/lib/postgres.ts` `getPostgresPool` now parses DSN→discrete params (was connectionString — the pg lib + colima-bridge scram rejects that form)
- 3 test users (admin/sysadmin/principal@jntucej.ac.in): pw=`123` (bcrypt re-set), `mfa_required=false`
- DB = 152 migrations, all 3 role logins verified 200, dashboards captured live

## PHASE STATUS (as of this resume)
- Phases 1–7: DONE (discovery, feature-registry, env, 152 migrations, synthetic data, top-3 roles RBAC, endpoint sweep).
- Phase 8: DONE for top-3 (admin/sysadmin/principal live dashboards + login + home + production-container captures = 7 screenshots). Empty/error/mobile states + the other 22 roles still pending.
- Phase 9: DONE (synthetic→DB→API→response proven via presence).
- Phase 10: FINAL REPORT written (09-final-report/final-report.md, all 14 sections).

## NEXT (if continuing)
1. Exercise the other ~22 discovered roles (login + RBAC each).
2. Capture empty/error states + mobile views for the 3 dashboards.
3. Decision: commit the uncommitted fixes (5 honest-501 stubs, @react-aria/utils, postgres.ts discrete-param fix)?
4. Owner review: the 40 risky migrations (P1-01 pgcrypto baseline).

## DO NOT
- Connect to / modify production. Local only.
- Force-push main (protected, ruleset 24805804: PR + merge-commit only).
- Rebuild the 11GB image unless explicitly asked (reclaimed for memory).
- Discard the uncommitted 501 stubs + package.json changes (they're real fixes).

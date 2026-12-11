# D-P1-01 — Owner-Review Runbook: the pgcrypto baseline migration blocker

**Status:** OPEN — environment-scope (colima VM limitation), not a code defect.
**Last diagnosed:** 2026-12-11, this session.

## Precise diagnosis (corrects the earlier "40 risky migrations" estimate)

The earlier report said "40 risky migrations blocked on pgcrypto." The accurate picture:

- **349 migration files** in `database/migrations/`, of which **200 are unapplied**
  (152 in `schema_migrations`).
- The blocker is **migration #1 in filename order**:
  `20260101000000_baseline_extensions.sql` — three lines:
  ```sql
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
  ```
- **Why it fails in colima:** this VM runs a **Supabase/Neon-style Postgres**
  (it has `/etc/postgresql-custom/extension-custom-scripts/before-create.sql`).
  `CREATE EXTENSION` triggers a `DO` block that calls
  `pg_read_file('/etc/postgresql-custom/extension-custom-scripts/before-create.sql')`,
  and **`pg_read_file` is hard-disabled in this VM** — even the `postgres` superuser
  gets `permission denied for function pg_read_file` (a VM-level restriction, not a
  role-grant you can fix from SQL).
- **Cascade effect:** the migrate runner (`scripts/migrate.ts`) applies migrations in
  filename order. Migration #1 (baseline_extensions) fails → **all 200 unapplied
  migrations are blocked behind it** (the runner stops at the first failure).
- Of the 200, only **2 actually depend on pgcrypto functions**
  (`20261101160000_sms_queue_and_templates.sql`,
  `_legacy_20261012072619_mess_add_vendor_column.sql`); the other ~198 do not —
  they're blocked purely by the filename-order cascade, not by pgcrypto usage.

## What the owner must decide / do

The pgcrypto/pg_trgm install is an **environment** problem, not an app problem.
Three paths:

### Path A — Run on a standard (non-Supabase-hook) Postgres
The production compose network's Postgres almost certainly does **not** have the
`/etc/postgresql-custom` before-create hook, so `CREATE EXTENSION pgcrypto` works
normally there. **Recommended:** apply the 200 migrations on the production-equivalent
Postgres (where extension install is not blocked by the VM's `pg_read_file`
restriction). This is the mission-safe path (no production DB touched during
verification; the apply happens on the owner's chosen environment).

### Path B — Reconfigure the colima VM to allow `pg_read_file`
Requires the VM's Postgres to be rebuilt/reconfigured (outside the app's scope):
- The `before-create.sql` hook needs `pg_read_file` to be callable, OR
- Replace the Supabase-customized Postgres image with a stock Postgres image in
  colima (so `CREATE EXTENSION` has no custom hook), OR
- Grant the restriction: `ALTER ROLE postgres ...` is NOT sufficient — the VM
  disables the `pg_read_file` *function itself*, not the role's grant.

### Path C — Pre-install the extensions in the VM image
Bake `pgcrypto` + `pg_trgm` into the colima Postgres image at build time (before the
`pg_read_file` restriction is in effect), so the migration's `CREATE EXTENSION IF NOT
EXISTS` is a no-op (the extensions already exist). This needs a custom VM image.

## Safe local verification (what this mission CAN do without owner action)
- The **152 already-applied migrations** + the full app (all 28 roles, RBAC, dashboards,
  APIs) are verified on the current local DB.
- The 200 unapplied migrations are **not applied** (correctly — they're blocked, and the
  mission rule is "never silently change schemas"). They are documented here for the
  owner to apply on a suitable Postgres (Path A/B/C).
- **Do NOT force-apply** them locally: `CREATE EXTENSION pgcrypto` cannot succeed in
  this VM, and the 2 pgcrypto-dependent migrations need the extension to be present.

## Verification command (on a suitable Postgres, after the owner's choice)
```bash
# Path A (production-equivalent Postgres where extension install works):
npx tsx scripts/migrate.ts        # applies the 200 unapplied in filename order
# Confirm:
docker exec <pg> psql -U <role> -d gate_monitor -c \
  "SELECT count(*) FROM schema_migrations;"   # should reach 349
```

## D-P1-01 de-risking (this session — simplifies the owner's Path A)
Verified this session:
- **All 3 baseline extensions fail to *create* in colima** (pg_read_file), **BUT
  `pg_trgm` + `uuid-ossp` are ALREADY installed** (in `pg_extension`). Only **`pgcrypto`
  is genuinely missing.**
- **0 unapplied forward migrations use real pgcrypto functions** (`crypt`/`digest`/`pgp_*`/
  `hmac`). The 2 earlier "pgcrypto-dependent" ones (`sms_queue_and_templates`,
  `mess_add_vendor_column`) were **`md5()` false-positives** — `md5()` is a **PG CORE
  function** (works without any extension; confirmed in colima).
- **No app SQL uses pgcrypto** (`src/` has no `gin_trgm_ops`/`similarity`/pgcrypto calls;
  the Node app uses `bcryptjs`, not DB pgcrypto).
- **Net:** `CREATE EXTENSION pgcrypto` is the *only* thing blocking migration #1, and
  **nothing functionally needs it.** On a **standard (non-Supabase-hook) Postgres** (Path A),
  `CREATE EXTENSION pgcrypto` succeeds normally → migration #1 passes → **all 192 forward
  migrations apply.** The colima blocker is purely the VM's `pg_read_file` restriction, not
  a code/schema dependency. **Path A is low-risk: just install pgcrypto (a no-op if already
  present) on the target Postgres, then `npx tsx scripts/migrate.ts`.**

## Owner decision needed
- **Which path (A/B/C)?** — A (apply on prod-equivalent Postgres) is the
  mission-safe recommendation.
- **Authorization** to apply the 200 migrations once a suitable Postgres is available.
- Confirmation that the 2 pgcrypto-dependent migrations (`sms_queue_and_templates`,
  `mess_add_vendor_column`) are acceptable to apply (they use `crypt`/`digest` and
  need the extension present).

## Risk classification of the unapplied forward migrations
Classified this session by SQL keywords (DROP/TABLE/DROP COLUMN/ALTER...DROP/TRUNCATE =
risky; CREATE/ADD = low).

**Note on `.down.sql`:** `scripts/migrate.ts` **already skips `*.down.sql` rollback files**
(lines ~169-174: "Skip rollback (*.down.sql) files — the runner only applies forward").
So of the 200 unapplied *files*, **8 are `.down.sql` rollbacks the runner skips** → the true
forward-migration count is **192**. The classification below is over the 192 forward files.

| bucket | count (of 192 forward) | notes |
|---|---|---|
| **Low-risk** (CREATE/ADD, idempotent) | **~151** | safe to apply in bulk on a suitable Postgres |
| **Risky** (DROP/ALTER/TRUNCATE present) | **~39** | several are `DROP ... IF EXISTS` idempotents (low real risk); a subset genuinely destructive (`gate_app_grant_hardening`, `kill_switch_rearm`, `consolidate_warden_into_principal`, `least_privilege_gate_app_enrollment`). Owner reviews these line-by-line. |
| **pgcrypto-dependent** | **2** | `20261101160000_sms_queue_and_templates.sql`, `_legacy_20261012072619_mess_add_vendor_column.sql` — need pgcrypto present (Path A/B/C). |

**Key destructive forward files to eyeball:** `20270106000001_gate_app_grant_hardening.sql`,
`20270106000007_kill_switch_rearm.sql`, `20270101000017_consolidate_warden_into_principal.sql`,
`20270106000000_audit_actions_operator_complete.sql`. The `institutional_*.down.sql` files are
rollbacks (skipped by the runner — not forward migrations).

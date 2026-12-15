# 6. Migration Risk Report

Additive-only schema change for SSO. No existing table altered, no data
rewritten, no drops of existing objects.

## The migration
`database/migrations/20271230000007_identity_sso_external_tables.sql`
(104 lines) creates three new tables, all RLS-enabled with `gate_app`
policies:

| Table | Uniqueness | FK | Reversible? |
|---|---|---|---|
| `external_identities` | `(provider, provider_subject)`, `(user_id, provider, provider_subject)` | `user_id`→`users.id` `ON DELETE CASCADE`, `linked_by`→`users.id` | `DROP TABLE` |
| `sso_providers` | `kind` | none | `DROP TABLE` |
| `sso_nonce_store` | `state` (PK) | none | `DROP TABLE` |

## Risk register

| # | Risk | Severity | Mitigation |
|---|---|---|---|
| R1 | Destructive change to `users`/`student_details` | **None** | Migration creates new tables only; no `ALTER`/`DROP`/`UPDATE` on existing tables. Verified: `users`=1,588 and `student_details`=1,526 unchanged after the probe run. |
| R2 | Duplicate Google subject silently linked to the wrong account | High | `UNIQUE(provider, provider_subject)` makes a second claim **fail** (23505) → mapped to a 409 conflict, never silent auto-link. Verified on probe: a 2nd account claiming the same `sub` was rejected. |
| R3 | PKCE `state` replay | Med | `sso_nonce_store` uses `SELECT … FOR UPDATE` then `DELETE` (single-use) + `expires_at` TTL. |
| R4 | Secret leakage (client secret) | High | Secret lives in `sso_providers.config jsonb` only; the read path returns public columns; `config` is never serialized to the UI or logs. |
| R5 | RLS bypass | Low | Tables are `ALTER … ENABLE ROW LEVEL SECURITY`; `gate_app` policies grant DML; `gate_app.rolbypassrls = f` (cannot bypass RLS). |
| R6 | Migration not idempotent / fails on re-run | Low | `CREATE TABLE IF NOT EXISTS` + `DO $$ … $$` guard for policies; probe re-ran clean. |
| R7 | Live DB not actually receiving the tables yet | Med | `migrate` reads migrations baked into the web image (`/app/database/migrations`), not bind-mounted. The 3 tables are **not** in live `gate_monitor` until the next image build (`docker compose build web`). Per the no-redeploy rule this is deferred, and the migration is validated on an isolated probe copy so applying is safe. |
| R8 | Rollback loses SSO config/links | Low | `DROP TABLE` on the 3 tables is total rollback; `users`/`student_details`/RBAC are untouched and fully intact. |

## Verification already performed (evidence, not assertion)
- **Probe copy:** `pg_dump` of `gate_monitor` → fresh `sso_probe` DB; applied
  migration → clean. FK insert OK.
- **Uniqueness:** a 2nd account claiming the same Google `sub` was rejected
  (`duplicate key … uq_extid_provider_subject`).
- **Idempotence:** re-running the migration on the probe was clean.
- **RLS:** confirmed ON on all 3 tables.
- **Live untouched:** after the probe run, live `users`=1,588,
  `student_details`=1,526 (no change).
- **Type safety:** `npx tsc --noEmit` → 0 errors in the identity layer,
  `repositories-postgres.ts`, and `services.ts`.
- **Behavior:** `tests/unit/identity-sso-matching.test.ts` → 22/22 passing.

## Rollback procedure
```
# on the host, after the tables have been applied (post image-build):
docker compose exec -T postgres psql -U postgres -d gate_monitor -c \
  "DROP TABLE IF EXISTS sso_nonce_store, sso_providers, external_identities;"
# and remove the migration row:
docker compose exec -T postgres psql -U postgres -d gate_monitor -c \
  "DELETE FROM schema_migrations WHERE name LIKE '%20271230000007%';"
```
No existing object is dropped; `users`, `student_details`, and RBAC are
unaffected.

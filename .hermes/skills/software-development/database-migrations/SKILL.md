---
name: database-migrations
description: "Fix migration replay failures, author safe SQL."
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [macos, linux]
metadata:
 hermes:
   tags: [database, migrations, sql, github, ci]
 category: software-development
 related_skills: [github, systematic-debugging]
---

# Database migrations

Work migrations under the migration-replay CI check: replay ALL migrations against a fresh database and fail fast on any error. Author defensively so migrations replay cleanly regardless of the exact live schema shape.

## Routing

| Task |
|---|
| Fix a migration that fails the replay check | `references/migration-replay-fix.md` |
| Author a new migration with safe `schema_migrations` record-keeping | `references/schema-migrations-record.md` |
| Author a new migration that expands a CHECK constraint before seeding | `references/migration-replay-fix.md` (§ Insert fails against a stale CHECK constraint) |
Merge a migration PR when CI is the blocker | `references/merge-when-closed.md`
| Audit deferred-VALIDATE constraints or GENERATED ALWAYS column expressions | `references/not-valid-and-generated-columns.md` |

## Core rules (always on)

1. **Verify the repo's migration directory and version-prefix format before creating a file.** Check existing files (e.g. `database/migrations/YYYYMMDDHHMMSS_name.sql` + `.down.sql`) rather than assuming `migrations/0001_...`; CI prefix validators reject mismatched digit lengths or duplicate prefixes.
2. **Migrations must replay in sequence against a fresh database.** A migration that only works against an existing live database will fail CI. Never rely on implicit prior state — guard every operation with `IF NOT EXISTS` / `DO $$ IF EXISTS ... END IF;` (including `CREATE POLICY` inside `DO $$ IF NOT EXISTS (SELECT 1 FROM pg_policies ...) THEN ... END IF; END $$;`).
2. **Reorder dependencies: modify constraints BEFORE you insert data.** If a migration inserts a row, the target table's CHECK constraint must have already been widened in the same migration. Insert-then-alter is the classic ordering bug.
3. **Record migration completion with a schema-introspecting block.** Never write a bare `INSERT INTO schema_migrations (version) VALUES (...)`; the table's optional columns (`filename`, `checksum`) change across repo eras, and a bare insert violates NOT NULL.
4. **Check constraints must not silently change shape.** If a table gets a new enum value (e.g. a `workflow_type` token), the constraint is the single source of truth for valid rows; widen it in the same migration, in both places if there are multiple tables.

## Pitfalls

- **Error cascade.** CI migration-replay errors can shift between attempts as each fix changes the replay path. The newest error is not always the same root cause — always read the failing migration's context (`grep -B3 ERROR`).
- **Inline vs named CHECK constraints.** PostgreSQL auto-names an inline `CHECK (...)` in a `CREATE TABLE` as `{table}_{column}_check`, not `{table}_{column}_type_check`. When rewriting such a constraint, drop both candidate names or use a `DO $$` block, otherwise `DROP CONSTRAINT IF EXISTS` silently no-ops and the new constraint fails to add.
- **Wrong table assumed.** A reference to a column that looks right (e.g. `id`) may not exist on the real table (`login_attempts` has `identifier` as PK). Verify column existence before fixing a query.
- **Closed PRs without branches.** A PR that shows `CLOSED` with no `mergedAt` may have its remote branch deleted. Verify the branch ref exists (`git ls-remote origin <branch>`) before attempting a merge.
- **Migration directory and version prefix.** Inspect the existing migration directory (`database/migrations/` vs `migrations/`) and filename prefix format (e.g. 14-digit timestamp + matching `.down.sql`) before authoring a new file — CI migration checks reject mismatched prefixes or duplicate version numbers.
- **Idempotent RLS policies.** PostgreSQL has no `CREATE POLICY IF NOT EXISTS`; wrap `CREATE POLICY` in a `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = ... AND tablename = ... AND policyname = ...) THEN CREATE POLICY ...; END IF; END $$;` block so replays never fail on existing policies.
- **Dynamic table names in PL/pgSQL `FOREACH` loops.** Writing `ALTER TABLE public."t"` inside `FOREACH t IN ARRAY tbls LOOP` treats `"t"` as a literal table name and fails with `relation "public.t" does not exist`; always use `EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);`.

## Style

- Prefer `DO $$ ... END $$;` blocks for schema introspection, and use `pg_tables` / `information_schema.columns` for existence checks.
- Keep the migration file a single chronological script; comments numbered to match the migration's documented steps.
- Run the replay locally if the repo exposes it; otherwise rely on the CI check as the source of truth. When no local database/Docker instance is available, document the exact ordered migration apply commands and post-apply verification queries in a server runbook rather than claiming live DB verification.

## References

- `references/migration-replay-fix.md`
- `references/schema-migrations-record.md`
- `references/not-valid-and-generated-columns.md`

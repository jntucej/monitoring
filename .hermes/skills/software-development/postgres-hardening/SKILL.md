---
name: postgres-hardening
description: "Hardening Postgres RLS with FORCE enforcement and CI gates."
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [macos, linux]
metadata:
  hermes:
    tags: [postgres, rls, security, ci, production]
    category: software-development
    related_skills: [database-migrations, requesting-code-review]
---

# Postgres RLS Hardening

## Core Rules

5. **`NOT VALID` constraints are not enforced until validated.** A constraint added as `NOT VALID` exempts all pre-existing rows permanently. Before relying on it, ship a validation script that (a) counts violating rows per constraint in a dry-run, (b) backfills from a trusted source column, and (c) runs `ALTER TABLE … VALIDATE CONSTRAINT` only when the count is zero. Add the constraint names to the deploy runbook as a one-time post-backfill checklist item.

## When to Use

- Hardening an existing Postgres schema: tables have RLS enabled but not forced
- Adding a new table that must be protected by RLS policies
- Adding a CI gate that catches owner-bypass regressions
- Building a public webhook endpoint (Telegram, Stripe, Alertmanager) that must be hardened
- Reviewing a migration that creates or alters RLS-protected tables

## Core Rules

1. **ENABLE + FORCE every table with policies.** `ENABLE ROW LEVEL SECURITY` alone leaves the table owner able to bypass all policies. `FORCE ROW LEVEL SECURITY` extends policies to the owner. A table with policies but without FORCE is a silent hole.

2. **Verify the application role is not superuser and has no `rolbypassrls`.** Run:
   ```sql
   SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;
   ```
   Both must be `false`. If the app connects as `postgres` or any superuser, RLS is inert.

3. **Add a CI gate that detects enabled-but-not-forced tables.** The self-heal migration forces existing tables at apply time; the gate catches tables created afterward. Without the gate, the next migration that `ENABLE`s RLS silently reopens the bypass.

4. **New tables in migrations must get both `ENABLE` and `FORCE` in the same migration.** Never ship a table with policies but without FORCE in the same migration file. The two-line diff is:
   ```sql
   ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;
   ALTER TABLE public.<table> FORCE ROW LEVEL SECURITY;
   ```

5. **Grant to a dedicated `service_role` with `USING (true)` for admin paths, and to `gate_app` for application paths.** RLS policies without an explicit `FOR ALL TO <role>` row are bypassable by any role that has table access.

## CI Gate Pattern

The gate is a pure catalog read, so it works against any DB connection (CI service, local docker, or live):

```sql
-- Which tables have RLS enabled but NOT forced?
SELECT c.relname
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public'
   AND c.relkind = 'r'
   AND c.relrowsecurity
   AND NOT c.relforcerowsecurity;
```

Exit 0 = all forced. Exit 1 = list the offenders. Exit 2 = no DB connection (skip, don't fail CI).

## Webhook / External-Endpoint Hardening

When adding a public HTTPS endpoint that accepts external callbacks (Telegram, Stripe, Alertmanager, etc.):

1. **Fail-closed secret check before any business logic.** Unconfigured secret → 503. Mismatch → 403. Use `timingSafeEqual`.
2. **CSRF exemption in `validateCsrf` for the external path.** External callbacks carry no browser `Origin` / `Sec-Fetch-Site` headers. Exempt the path; the shared-secret check inside the route is the auth boundary.
3. **Idempotency key for the dedup mechanism.** Telegram retries non-2xx updates; Stripe can redeliver webhooks. Store processed IDs with a TTL so a retry doesn't double-execute.
4. **FOR UPDATE lock on the state transition** (e.g. claiming a token, marking a record as used) so two concurrent requests can't both succeed.
5. **Hash-only token at rest.** Store `sha256(token)` in the DB; the plaintext lives only in the outbound link. A DB leak does not let an attacker replay links.

## Pitfalls

- **`FORCE ROW LEVEL SECURITY` is not in the migration's `ENABLE` call.** They are separate `ALTER TABLE` statements. A migration that calls only `ENABLE` on a new table is a regression. Grep the migration file for both.
- **`FOR ALL TO service_role USING (true)` policy must exist before the table is usable.** Without it, even `service_role` gets zero rows back when RLS is ON. Add the policy in the same migration as the `CREATE TABLE`.
- **CSRF exemption for external webhooks must cover all external callbacks in the repo.** If you add `/api/webhooks/stripe` without adding it to the `CSRF_EXEMPT` set, the middleware returns 403 before the route's secret check ever runs. Grep for all webhook paths when extending.
- **The dedup table must also have RLS ENABLE+FORCE** if it's in the `public` schema and the app connects as `gate_app`. Otherwise the INSERT into the dedup table fails under RLS.
- **`ALTER TABLE ... FORCE ROW LEVEL SECURITY` on a table with no policies is a no-op.** It only matters when at least one policy exists on the table. Don't waste a migration forcing RLS on a table that has no policies.

## Standing User Preference

- This user treats Postgres hardening as production infrastructure work, not academic exercise. All security findings get fixed in the same commit cycle without deferral. No "out of scope" or "bigger project" pushback.

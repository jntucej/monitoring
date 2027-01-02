# SECURITY PHASE 2 — MIGRATION GUIDE

Ordered production migration for M5 + M6. All migrations are **additive and
idempotent**; rollback files are **undo-only** (they restore prior behavior,
they do not improve security).

## Pre-flight

1. Confirm the target database is the one you intend to migrate. Record
   `SELECT current_database()` before the first statement.
2. Back up the database:
   ```
   pg_dump -Fc -d <db> -f /backup/seciso_$(date +%Y%m%d).dump
   ```
3. Verify pgsodium ≥ 3.1.8:
   ```sql
   SELECT extversion FROM pg_extension WHERE extname = 'pgsodium';
   ```
4. Ensure the Ed25519 public keypair for `kid=k1` (and `k2` for rotation) is
   already registered in `auth_keys` (Phase 1 M001/M002). The private key must
   be held outside PostgreSQL (KMS / secret provider in production).

## Migration order (strict)

```
security_001_auth_tables.sql          -- M001 (Phase 1)
security_002_pgsodium_verifier.sql    -- M002 (Phase 1)
security_003_notification_producer.sql -- M003 (Phase 1)
security_004_rls_write_policies.sql   -- M004 (Phase 1)
security_005_definer_rescope.sql      -- M005 (Phase 2)
security_006_pool_hygiene.sql         -- M006 (Phase 2)
```

### M5 — `security_005_definer_rescope.sql`

Applies in a single transaction. Steps:
1. Pin `search_path` on all 44 `SECURITY DEFINER` fns.
2. Remove `PUBLIC` EXECUTE from all 44 DEFINER fns.
3. Rewire 4 P0 fns to gate on `session_user='gate_app'` + `app.auth_verified='1'` + role.
4. Convert 10 read-only fns to `SECURITY INVOKER`.
5. Replace `delete_user_with_auth`'s broad `EXCEPTION WHEN OTHERS → RETURN FALSE`
   with a targeted handler (D-4 fix).

**Post-apply verification:**
```sql
SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE p.prosecdef AND n.nspname='public' AND p.proconfig IS NULL;
-- expected: 0
```

### M6 — `security_006_pool_hygiene.sql`

Applies in a single transaction. Steps:
1. Create `gate_reset_identity()`.
2. Harden `auth.uid()` to require `app.auth_verified='1'` or trusted service role.
3. Create `gate_notif_producer` role (INSERT-only on `notification_email_queue`).
4. Create `enqueue_email()` DEFINER fn (owner `supabase_admin`, runs as `gate_notif_producer`).
5. `REVOKE INSERT ON notification_email_queue FROM gate_app;`
6. `GRANT EXECUTE ON enqueue_email TO gate_app;`

**Post-apply verification:**
```sql
SELECT has_table_privilege('gate_app','notification_email_queue','INSERT');
-- expected: false
SELECT count(*) FROM pg_auth_members m
  JOIN pg_roles gr ON gr.oid=m.member JOIN pg_roles r ON r.oid=m.roleid
  WHERE gr.rolname='gate_app' AND r.rolname='gate_notif_producer';
-- expected: 0
```

### Application deploy

After M5 + M6 are live, deploy the application changes atomically:
- `src/lib/postgres.ts` (M6 pool hygiene — `gate_reset_identity` on every release)
- `src/lib/notification-service.ts` (Workstream C — `enqueue_email` routing)
- `src/lib/ed25519-token.ts` (app-side signer; point `loadEd25519KeyPair` at KMS)

Deploy the app **after** the migrations, not before — the app's
`gate_reset_identity()` call will fail on a DB that lacks the M6 function.

## Rollback (undo-only)

```
security_006_pool_hygiene_rollback.sql   -- undo M6
security_005_definer_rescope_rollback.sql -- undo M5
```

See `SECURITY_PHASE2_ROLLBACK_GUIDE.md` for details and the post-rollback
verification.

## Notes

- M5 and M6 are independent; M6 does not depend on M5 (M5 hardens existing
  fns; M6 adds new ones + revokes a privilege). M6's `enqueue_email` is
  `SECURITY DEFINER` and is already `search_path`-pinned at creation.
- The rollback files do NOT restore `gate_notif_producer` to a less-secure
  state — they remove it entirely. If you rolled back M6 but still have the
  application calling `enqueue_email`, the app will fail; roll back the app
  first.

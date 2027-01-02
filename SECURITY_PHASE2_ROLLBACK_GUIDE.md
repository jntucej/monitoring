# SECURITY PHASE 2 — ROLLBACK GUIDE

Rollback is **undo-only**: it restores the pre-M5/M6 state. It does NOT improve
security — a rolled-back system is less secure, not more. Use it only for
incident recovery (a migration defect that must be reverted to restore
availability).

## Rollback order (reverse of apply order)

```
1. security_006_pool_hygiene_rollback.sql
2. security_005_definer_rescope_rollback.sql
```

## Pre-rollback

- **Roll back the application first.** The M5/M6 application changes
  (`postgres.ts` calling `gate_reset_identity`, `notification-service.ts`
  calling `enqueue_email`) will fail against a rolled-back database:
  - `gate_reset_identity` no longer exists → `postgres.ts` finally-block
    cleanup throws (connections destroyed, pool starves).
  - `enqueue_email` no longer exists → `sendEmailNotification` throws.
- Revert the app to the pre-Phase-2 build, then run the DB rollbacks.

## M6 rollback — `security_006_pool_hygiene_rollback.sql`

Restores:
- `auth.uid()` to the GUC-trusting original (returns
  `current_setting('request.jwt.claim.sub', true)::uuid` directly).
- `REVOKE` of `gate_notif_producer` membership; `DROP ROLE gate_notif_producer`.
- `DROP FUNCTION enqueue_email`.
- `DROP FUNCTION gate_reset_identity`.
- `GRANT INSERT ON notification_email_queue TO gate_app` (re-opens the
  direct-queue path).

Post-rollback verification:
```sql
-- auth.uid is back to trusting the GUC:
SELECT prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='auth' AND p.proname='uid';
-- expected: 'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid;'

-- gate_notif_producer gone:
SELECT count(*) FROM pg_roles WHERE rolname='gate_notif_producer';  -- expected: 0

-- gate_app can INSERT into the queue again:
SELECT has_table_privilege('gate_app','notification_email_queue','INSERT'); -- expected: true

-- enqueue_email / gate_reset_identity gone:
SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname IN ('enqueue_email','gate_reset_identity');
-- expected: 0
```

## M5 rollback — `security_005_definer_rescope_rollback.sql`

Restores:
- The 10 `SECURITY INVOKER` fns back to `SECURITY DEFINER` (re-escalation).
- `delete_user_with_auth` back to the broad `EXCEPTION WHEN OTHERS → RETURN FALSE`
  (the D-4 masking is reintroduced — the security gate is still present but
  its exceptions are swallowed again).
- `search_path` pinning on the 44 DEFINER fns is **NOT** removed (pinning is
  a strict hardening; leaving it is harmless and is not part of the security
  regression being rolled back). This is deliberate: the rollback does not
  reopen the shadowing risk.

Post-rollback verification:
```sql
-- INVOKER fns are back to DEFINER:
SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND NOT p.prosecdef
  AND p.proname IN ('is_sysadmin', /* + 9 others */);
-- expected: 0 rows

-- delete_user_with_auth has the broad handler again:
SELECT prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='delete_user_with_auth';
-- expected: contains 'EXCEPTION WHEN OTHERS THEN RETURN FALSE'

-- search_path still pinned (intentional, not rolled back):
SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE p.prosecdef AND n.nspname='public' AND p.proconfig IS NULL;
-- expected: 0
```

## After rollback

- Run the full acceptance suite (`node security/sec-tests/acceptance.test.mjs`)
  against the rolled-back DB. Note: the Phase 2 §D/§I/§C/§X tests will now
  FAIL (they assert M5/M6 state). This is expected — those tests are
  regression guards for the hardening that was just removed. Phase 1's 44
  tests should still pass.
- Record the rollback timestamp and the incident ID.
- **Do not** re-apply M5/M6 until the incident is root-caused and the
  migration defect is fixed in the migration files (not by loosening the
  hardening).

## What rollback does NOT do
- Does not drop the Phase 1 `auth_keys`, `auth_nonce`, `auth_revoked` tables.
- Does not drop the pgsodium extension.
- Does not restore `gate_app` membership in `gate_notif_producer` (the role
  itself is dropped, so membership is moot).
- Does not remove the `gate_app` RLS write policies from M004 (Phase 1).

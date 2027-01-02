# SECURITY IMPLEMENTATION CHECKPOINT

Timestamp: 2027-01-02 (IST, session-local)
State: ISOLATED ENVIRONMENT ESTABLISHED — implementation phase started.

## Isolated environment (VERIFIED)
- Container: `seciso_postgres` (supabase/postgres:17.6.1.136, same image as prod)
- Database: `seciso` @ 127.0.0.1:5434, local-only password in `/tmp/seciso_pgpass`
- Topology mirrored from prod: 604 public tables, 225 RLS policies, 44 SECURITY DEFINER fns
- Extensions: pgsodium 3.1.8 INSTALLED, 137 functions; Ed25519 API verified live:
  - `crypto_sign_detached(message bytea, key bytea) → bytea` (key = 64-byte sk||pk, sig 64B)
  - `crypto_sign_verify_detached(sig bytea, message bytea, key bytea) → boolean`
  - `crypto_sign_new_keypair() → pgsodium.crypto_sign_keypair` (96B: pk32||sk64)
- Synthetic test data: 4 users (admin/faculty/2 students), 17 role codes, 1 location
- Guards: `current_database()='seciso'` asserted; no prod DSN/secrets; no shared volume
- Production untouched: gate_postgres, gate_monitor, all prod services healthy

## Migration plan (ordered, reversible)
- M1 `security_001_auth_tables.sql` — auth_keys, auth_nonce, auth_revoked,
  muster_operator_assignments, feature_flags tables + indexes
- M2 `security_002_pgsodium_verifier.sql` — pgsodium ext, gate_verify_auth(),
  gate_consume_nonce(), key-seed role gate_auth_keymgr + rotation helpers
- M3 `security_003_notification_producer.sql` — gate_notif_producer role,
  enqueue_email() DEFINER boundary, producer_types allowlist, REVOKE direct
  INSERT from gate_app
- M4 `security_004_rls_write_policies.sql` — write policies on the 6 target
  tables (feature_flags boundary, muster operator assignment, governance txn
  context, announcement ack propagation, movement_logs)
- M5 `security_005_definer_rescope.sql` — pin search_path on all 44 fns,
  REVOKE PUBLIC EXECUTE, explicit GRANTs, GUC-trust removal on P0 fns
- M6 `security_006_pool_hygiene.sql` — pool-checkout RESET statements,
  auth.uid() hardening (do not trust forgeable GUC alone when token present)

## App-side changes (option A, code)
- `src/lib/postgres.ts`: transaction-local GUCs in withTransaction/withOutboxTransaction,
  RESET on pool release, no session-scoped identity leak
- `src/lib/notification-service.ts`: route email enqueue through
  `public.enqueue_email` DEFINER (no direct queue insert)
- `src/lib/auth-token.ts`: sign Ed25519 request tokens (private key in
  env, never in DB)

## Test harness
- `security/sec-tests/` — Node + pg, isolated-env only, DB-name guard,
  runs §P/§Q/§T/§V + regression acceptance list from the mandate

## Status
- DISCOVERED/VERIFIED: env, API surface, grant topology, policy inventory
- IMPLEMENTED: (in progress)
- NOT AUTHORIZED: production migration, production grant/revoke, production deploy

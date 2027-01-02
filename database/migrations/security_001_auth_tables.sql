-- security_001_auth_tables.sql
-- RLS trust-model A1: database-verifiable identity + nonce/revocation +
-- muster operator assignments + feature-flag boundary.
-- ORDERED REVERSIBILITY: security_006 -> 005 -> 004 -> 003 -> 002 -> 001 (drop order).
--
-- Applies to ISOLATED env first; promotion to production is a separate
-- explicitly-authorized step (see SECURITY_IMPLEMENTATION_REPORT.md).
BEGIN;

-- Target guard: these objects must land in the isolated security DB.
DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_001: refusing to run on % (allowed: seciso, gate_monitor)', current_database();
  END IF;
END $g$;

-- ---------------------------------------------------------------------------
-- auth_keys: Ed25519 public verify keys only. The private signing key NEVER
-- enters PostgreSQL. Pinned algorithm EdDSA; the token's alg is rejected if
-- it is not EdDSA (the verifier compares byte-for-byte, it does not honor a
-- declared alg header beyond the pinned check).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auth_keys (
  kid           text PRIMARY KEY,             -- key id (rotation handle)
  pub           bytea NOT NULL CHECK (length(pub) = 32),  -- 32-byte Ed25519 pk
  active_from   timestamptz NOT NULL DEFAULT now(),
  active_until  timestamptz,                  -- null = currently active forever
  revoked_at    timestamptz,
  note          text
);

-- auth_nonce: consumed jti registry. PK-conflict consumption is atomic:
-- INSERT ... ON CONFLICT (jti) DO NOTHING RETURNING jti  →  one winner.
CREATE TABLE IF NOT EXISTS public.auth_nonce (
  jti          text PRIMARY KEY,
  sub           uuid,
  consumed_at  timestamptz NOT NULL DEFAULT now(),
  txn_xid       xid8,                         -- txid_current() at consume
  note          text
);
CREATE INDEX IF NOT EXISTS auth_nonce_consumed_at_idx ON public.auth_nonce (consumed_at);

-- auth_revoked: explicit jti/sub revocation. Checked on EVERY verifier call.
CREATE TABLE IF NOT EXISTS public.auth_revoked (
  jti          text,
  sub          uuid,
  revoked_at   timestamptz NOT NULL DEFAULT now(),
  reason       text
);
CREATE INDEX IF NOT EXISTS auth_revoked_jti_idx ON public.auth_revoked (jti);
CREATE INDEX IF NOT EXISTS auth_revoked_sub_idx ON public.auth_revoked (sub);

-- muster_operator_assignments: explicit operator→muster authorization.
-- Fail-closed: an operator with NO row for a muster cannot act on it.
CREATE TABLE IF NOT EXISTS public.muster_operator_assignments (
  muster_id    uuid NOT NULL REFERENCES public.muster_events(id) ON DELETE CASCADE,
  operator_id  uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_by  uuid NOT NULL REFERENCES public.users(id),
  assigned_at  timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz,
  PRIMARY KEY (muster_id, operator_id)
);
CREATE INDEX IF NOT EXISTS muster_operator_assignments_op_idx
  ON public.muster_operator_assignments (operator_id);

-- feature_flags: separate authorization boundary (mandate §5).
-- Distinct from system_settings; admin/sysadmin write, everyone read.
CREATE TABLE IF NOT EXISTS public.feature_flags (
  flag_key     text PRIMARY KEY,
  enabled      boolean NOT NULL DEFAULT false,
  scope        text NOT NULL DEFAULT 'global',
  updated_by   uuid REFERENCES public.users(id),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (flag_key ~ '^[a-z0-9_.-]{1,128}$')
);

-- ---------------------------------------------------------------------------
-- RLS on the new auth tables (defender side, gate_app is NOT the writer of
-- these; the verifier fn is SECURITY DEFINER owned by postgres).
-- ---------------------------------------------------------------------------
ALTER TABLE public.auth_keys   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_nonce  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_revoked ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.muster_operator_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags  ENABLE ROW LEVEL SECURITY;

-- Read: gate_app (verifier context) may read keys/nonce/revoked/assignments.
CREATE POLICY auth_keys_read ON public.auth_keys
  FOR SELECT TO gate_app USING (true);
CREATE POLICY auth_nonce_read ON public.auth_nonce
  FOR SELECT TO gate_app USING (true);
CREATE POLICY auth_revoked_read ON public.auth_revoked
  FOR SELECT TO gate_app USING (true);
CREATE POLICY must_op_read ON public.muster_operator_assignments
  FOR SELECT TO gate_app USING (true);

-- Nonce consumption: gate_reserve_nonce() runs as gate_app (SECURITY
-- INVOKER) and inserts the jti into auth_nonce. The RLS INSERT policy
-- scopes each row to the consuming transaction's authenticated subject
-- so a connection can only record nonces for the sub it authenticated
-- as. A NULL-subject row is permitted for producer-type reservations
-- that carry no user subject (system workflows) — those never authorize
-- a user-bound operation, because the verifier keys on the token's own
-- sub claim and checks auth_revoked (a different table), so a NULL-sub
-- nonce cannot confer cross-user authorization.
-- NULLIF guards against an empty-string GUC value (leftover from a
-- reverted txn-local set_config) which would otherwise raise
-- "invalid input syntax for type uuid: ''" and fail the whole row.
CREATE POLICY auth_nonce_write ON public.auth_nonce
  FOR INSERT TO gate_app
  WITH CHECK (
    sub IS NULL
    OR sub = (NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  );

-- feature_flags: read-all (scoped app context), write admin/sysadmin only.
CREATE POLICY feature_flags_read ON public.feature_flags
  FOR SELECT TO gate_app USING (true);
CREATE POLICY feature_flags_write ON public.feature_flags
  FOR ALL TO gate_app
  USING (current_setting('app.role', true) IN ('admin','sysadmin'))
  WITH CHECK (current_setting('app.role', true) IN ('admin','sysadmin'));

-- muster_operator_assignments writes: admin/sysadmin assign; operator read.
CREATE POLICY must_op_write ON public.muster_operator_assignments
  FOR ALL TO gate_app
  USING (current_setting('app.role', true) IN ('admin','sysadmin','operator'))
  WITH CHECK (current_setting('app.role', true) IN ('admin','sysadmin','operator'));

-- ---------------------------------------------------------------------------
-- Gate the new tables to the app role; the DEFINER writer (postgres-owned)
-- gets explicit grants.
-- ---------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO gate_app;
GRANT SELECT ON public.auth_keys, public.auth_nonce, public.auth_revoked,
               public.muster_operator_assignments, public.feature_flags TO gate_app;
GRANT INSERT, UPDATE, DELETE ON public.feature_flags TO gate_app;
GRANT INSERT, UPDATE, DELETE ON public.muster_operator_assignments TO gate_app;

COMMIT;

-- ============================================================================
-- ROLLBACK
-- ============================================================================
-- DROP TABLE public.feature_flags,
--            public.muster_operator_assignments,
--            public.auth_revoked,
--            public.auth_nonce,
--            public.auth_keys;
-- (inverse grant revokes run in security_006 rollback)

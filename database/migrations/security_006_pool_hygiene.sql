-- security_006_pool_hygiene.sql
-- M6: connection-pool and identity hygiene.
--
-- Problem (established in Phase 1): the app's query() sets identity GUCs
-- with set_config(..., false) (session scope). A session-scoped GUC survives
-- client.release() and the next transaction on the same pooled connection,
-- leaking user A's identity into user B's request.
--
-- Fix, in two coordinated layers:
--   (1) gate_reset_identity(): transaction-safe RESET of the exact
--       security-sensitive GUCs (not RESET ALL). Called on every pool
--       release (success / exception / rollback / timeout / cancel) from
--       the application's postgres.ts.
--   (2) harden auth.uid() so a present-but-unverified session GUC is NOT
--       accepted as a valid authenticated identity: auth.uid() returns
--       non-NULL only when the identity is transaction-bound AND the
--       request was authenticated (app.auth_verified = '1'), or when the
--       caller is a service/admin context that legitimately has no user
--       token. A stale or forged GUC alone therefore yields NULL.
--
-- Idempotent; ordered after security_005.
BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_006: refusing to run on %', current_database();
  END IF;
END $g$;

-- ============================================================================
-- (1) gate_reset_identity(): clear all security-sensitive GUCs on this
--     connection. Safe to call from any context (success/failure); each
--     set_config is individual so a partial failure does not abort cleanup.
--     The app calls this in the finally-block before releasing a pooled
--     connection; if this fails, the connection is destroyed, not reused.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.gate_reset_identity()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SET search_path = public, pg_temp
AS $f$
BEGIN
  BEGIN PERFORM set_config('app.current_user_id',   '', false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN PERFORM set_config('app.user_id',            '', false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN PERFORM set_config('app.current_user_role',  '', false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN PERFORM set_config('app.current_role',       '', false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN PERFORM set_config('app.role',               '', false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN PERFORM set_config('app.auth_verified',      '', false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN PERFORM set_config('app.requested_setting_key','',false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN PERFORM set_config('request.jwt.claim.sub',  '', false); EXCEPTION WHEN others THEN NULL; END;
  BEGIN RESET ROLE; EXCEPTION WHEN others THEN NULL; END;
END;
$f$;

-- PUBLIC may call gate_reset_identity: it only clears GUCs and never
-- elevates privileges, so it is safe for any role to invoke on its own
-- connection (defense in depth for the pool cleanup path).
GRANT EXECUTE ON FUNCTION public.gate_reset_identity() TO PUBLIC;

-- ============================================================================
-- (2) Harden auth.uid() (auth schema).
--
-- Original:
--   select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
--
-- Defect: a caller can set request.jwt.claim.sub to any UUID and obtain a
-- non-NULL "authenticated" identity with no actual authentication.
--
-- New contract: auth.uid() returns the subject ONLY when:
--   (a) the request was authenticated in this transaction — the app sets
--       app.auth_verified = '1' after gate_verify_auth() succeeds — OR
--   (b) the effective caller (current_user, which respects SET ROLE) is a
--       trusted service/admin role that legitimately has no per-user token.
--
-- Why current_user, not session_user:
--   Supabase's anon / authenticated roles reach the DB by SET ROLE-ing from
--   a service connection (session_user stays the connecting role,
--   current_user becomes anon/authenticated). A forged
--   request.jwt.claim.sub by anon must yield NULL. A directly-connected
--   gate_app has session_user=gate_app AND current_user=gate_app, so the
--   trusted-context check on current_user covers both the direct-login and
--   the SET ROLE paths.
--
-- Trusted-context roles: service_role, supabase_admin, supabase_auth_admin,
-- postgres — roles that perform privileged system work without a per-user
-- token. anon / authenticated / gate_app / gate_service are NOT in this
-- list: gate_app must authenticate via app.auth_verified (set after
-- gate_verify_auth passes); anon/authenticated must not self-assert an
-- identity.
--
-- auth.uid() is owned by supabase_auth_admin; supabase_admin (superuser)
-- re-creates it. search_path pinned to auth, public, pg_temp.
-- ============================================================================
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = auth, public, pg_temp
AS $f$
DECLARE
  sub text;
BEGIN
  sub := current_setting('request.jwt.claim.sub', true);
  IF sub IS NULL OR btrim(sub, '') = '' THEN
    RETURN NULL;  -- no subject GUC at all
  END IF;

  -- Authenticated path: the signed token was verified this transaction.
  IF current_setting('app.auth_verified', true) = '1' THEN
    RETURN sub::uuid;
  END IF;

  -- Trusted service/admin context (no per-user token expected):
  -- the effective caller is a known privileged service role.
  -- current_user respects SET ROLE, so this covers both the direct-login
  -- and the Supabase SET ROLE paths.
  IF current_user IN ('service_role', 'supabase_admin',
                      'supabase_auth_admin', 'postgres') THEN
    RETURN sub::uuid;
  END IF;

  -- A present-but-unauthenticated GUC is NOT accepted.
  RETURN NULL;
END;
$f$;

-- Preserve the original EXECUTE ACL (public read; the function is called
-- from RLS policies running as the invoking role).
GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;

-- The application (gate_app) must call auth.uid() to read the
-- authenticated subject; grant schema USAGE on auth to gate_app.
GRANT USAGE ON SCHEMA auth TO gate_app;

COMMIT;

-- ============================================================================
-- ROLLBACK (inverse order)
-- ============================================================================
-- REVOKE EXECUTE ON FUNCTION public.gate_reset_identity() FROM PUBLIC;
-- DROP FUNCTION public.gate_reset_identity();
-- Restore auth.uid() to the original single-line body:
--   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
--   $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- (documented trade-off: rollback restores the GUC-trust defect; re-apply
--  security_006 to re-harden)

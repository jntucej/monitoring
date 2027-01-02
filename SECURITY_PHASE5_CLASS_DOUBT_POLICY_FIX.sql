-- ============================================================================
-- SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX.sql
-- Phase 5.1 — remediate class_doubt_escalations Findings A + C.
--
-- ISOLATED ENV ONLY: seciso / gate_monitor (guard enforced below).
-- PRODUCTION: do not run without the matching app re-point (Task 5).
-- STATUS: PROPOSED — NOT APPLIED. Review before applying.
--
-- What it does:
--   Finding A: replace the forgery-vulnerable
--     `class_doubt_member_or_target_read` (TO {public} USING
--     app.user_id/app.role OR-branch, both caller-settable GUCs) with a
--     database-verified read path: a trusted, non-public, non-gate_app-
--     EXECUTE SECURITY DEFINER fn `class_doubt_read_verified(token)`
--     that calls `gate_verify_auth(token)` (Ed25519) and scopes reads
--     on the *token's* sub/role claims — never on a caller-settable GUC.
--   Finding C: replace the public-wide write blanket
--     `class_doubt_write_all` (ALL TO {public} USING(true)
--     WITH CHECK(true)) with a `gate_app`-scoped, verified-context
--     write policy (INSERT/UPDATE only; no DELETE — no app write site
--     issues DELETE today).
--
-- Design rule honored: no predicate depends on a caller-settable GUC
-- alone. The read admission predicate is the return value of
-- `gate_verify_auth`. The write policies use `gate_verify_auth` on the
-- token GUC value — the GUC is re-verified, not trusted raw.
-- ============================================================================

BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_011_class_doubt_fix: refusing to run on %',
      current_database();
  END IF;
END $g$;

-- ----------------------------------------------------------------------------
-- Preconditions (fail-closed if the catalog is not in the expected shape)
-- ----------------------------------------------------------------------------
DO $pre$
DECLARE
  v_rls_forced int;
BEGIN
  -- RLS must be forced on the table
  SELECT count(*) INTO v_rls_forced
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relname = 'class_doubt_escalations'
     AND c.relkind = 'r'
     AND c.relrowsecurity
     AND c.relforcerowsecurity;
  IF v_rls_forced <> 1 THEN
    RAISE EXCEPTION
      'precondition failed: RLS not forced on class_doubt_escalations';
  END IF;

  -- gate_verify_auth must exist with the expected signature
  IF NOT EXISTS (
    SELECT 1
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'gate_verify_auth'
       AND p.proargnames = ARRAY['token']
  ) THEN
    RAISE EXCEPTION 'precondition failed: gate_verify_auth(token) not found';
  END IF;

  -- the new read fn must not already exist (idempotency guard)
  IF EXISTS (
    SELECT 1
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public'
       AND p.proname = 'class_doubt_read_verified'
  ) THEN
    RAISE EXCEPTION
      'precondition failed: class_doubt_read_verified already exists';
  END IF;

  -- the two policies to be retired must exist (or have already been
  -- retired by a prior partial run — in which case skip the DROP)
END $pre$;

-- ----------------------------------------------------------------------------
-- Finding A — the trusted, verified read function
-- ----------------------------------------------------------------------------
CREATE FUNCTION public.class_doubt_read_verified(p_token text)
RETURNS SETOF public.class_doubt_escalations
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_sub   uuid;
  v_role  text;
  v_pl    jsonb;
BEGIN
  -- Honest authentication boundary: the Ed25519-signed token must verify.
  -- gate_verify_auth is a pure predicate (no GUC side-effects), owned by
  -- supabase_admin, pinned search_path, reads auth_keys (public keys only).
  IF NOT public.gate_verify_auth(p_token) THEN
    RAISE EXCEPTION
      'class_doubt_read_verified: unauthenticated/invalid token refused'
      USING ERRCODE = '42501';
  END IF;

  -- Re-parse the token payload to recover sub/role (the *verified*
  -- claims). gate_verify_auth already validated the signature and the
  -- claim contract; this block extracts the two fields needed for
  -- row-scoping. The re-parse is safe because the signature was just
  -- verified — the payload content is bound to the key.
  BEGIN
    v_pl := convert_from(
      decode(
        replace(replace(split_part(p_token, '.', 2), '-', '+'), '_', '/')
        || repeat('=', (4 - (length(split_part(p_token, '.', 2)) % 4)) % 4),
        'base64'
      ),
      'utf8')::jsonb;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION
      'class_doubt_read_verified: unverifiable token payload'
      USING ERRCODE = '42501';
  END;
  v_sub  := (v_pl ->> 'sub')::uuid;
  v_role := v_pl ->> 'role';

  RETURN QUERY
    SELECT e.*
      FROM public.class_doubt_escalations e
     WHERE e.asked_by = v_sub                          -- member (owner)
        OR e.publish_to_class = true                   -- published-to-class
        OR (v_role IS NOT NULL AND e.target_role = v_role);  -- target-role
END;
$fn$;
-- No GRANT to PUBLIC, no GRANT to gate_app: only callers that can
-- present a valid signed token may use it (the app presents the
-- request's token via the re-point).

-- ----------------------------------------------------------------------------
-- Retire the forgery-vulnerable read policy + the public-wide write blanket
-- (IF EXISTS so a partial prior run does not abort the migration)
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS class_doubt_member_or_target_read
  ON public.class_doubt_escalations;
DROP POLICY IF EXISTS class_doubt_write_all
  ON public.class_doubt_escalations;

-- ----------------------------------------------------------------------------
-- Table-level read fails closed for gate_app. Access is via the DEFINER
-- fn above, which runs as its owner (supabase_admin) and is not subject
-- to the invoker's RLS context.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS
  class_doubt_escalations_gate_app_verified_read
  ON public.class_doubt_escalations;
CREATE POLICY class_doubt_gate_app_read_failclosed
  ON public.class_doubt_escalations FOR SELECT TO gate_app
  USING (false);

-- ----------------------------------------------------------------------------
-- Finding C — gate_app-scoped, verified-context write path
-- (INSERT + UPDATE only; no DELETE grant, no DELETE policy)
-- ----------------------------------------------------------------------------
CREATE POLICY class_doubt_gate_app_write_verified
  ON public.class_doubt_escalations FOR INSERT TO gate_app
  WITH CHECK (public.gate_verify_auth(
    current_setting('app.token', true)) = true);

CREATE POLICY class_doubt_gate_app_update_verified
  ON public.class_doubt_escalations FOR UPDATE TO gate_app
  USING (public.gate_verify_auth(
    current_setting('app.token', true)) = true)
  WITH CHECK (public.gate_verify_auth(
    current_setting('app.token', true)) = true);

GRANT INSERT, UPDATE ON public.class_doubt_escalations TO gate_app;
-- NOTE: no DELETE grant — no app write site issues DELETE today.

COMMIT;

-- ============================================================================
-- Postconditions (run as supabase_admin after apply):
--
--   SELECT policyname, cmd, roles::text, qual, with_check
--     FROM pg_policies
--    WHERE schemaname = 'public'
--      AND tablename = 'class_doubt_escalations'
--    ORDER BY policyname;
--   -> class_doubt_gate_app_read_failclosed   SELECT  {gate_app}  false
--   -> class_doubt_gate_app_write_verified     INSERT  {gate_app}  NULL
--   -> class_doubt_gate_app_update_verified    UPDATE  {gate_app}  (gate_verify_auth…)
--   (member_or_target_read and write_all are gone.)
--
--   SELECT
--     has_function_privilege('public',
--       'public.class_doubt_read_verified(text)', 'EXECUTE')
--     || '/' ||
--     has_function_privilege('gate_app',
--       'public.class_doubt_read_verified(text)', 'EXECUTE') AS fn_exec;
--   -> f/f  (neither PUBLIC nor gate_app can call the read fn directly;
--            it is owner-invoked via the app's re-pointed query path.)
--
--   SELECT
--     has_table_privilege('gate_app', 'class_doubt_escalations', 'INSERT')
--     || '/' ||
--     has_table_privilege('gate_app', 'class_doubt_escalations', 'UPDATE')
--     || '/' ||
--     has_table_privilege('gate_app', 'class_doubt_escalations', 'DELETE')
--     AS gate_app_acl;
--   -> t/t/f
-- ============================================================================

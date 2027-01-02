-- ============================================================================
-- SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX_ROLLBACK.sql
-- Phase 5.1 — reverses SECURITY_PHASE5_CLASS_DOUBT_POLICY_FIX.sql back to the
-- pre-Phase-5.1 catalog.
--
-- STATUS: PROPOSED — NOT APPLIED.
-- What it does:
--   1. Drops the new gate_app-scoped verified write policies + the
--      fail-closed read policy created by the forward migration.
--   2. Re-creates the two retired policies byte-identical to their
--      pre-fix shape (class_doubt_member_or_target_read and
--      class_doubt_write_all).
--   3. Re-creates the Phase 3 verified-read policy for gate_app.
--   4. Drops the class_doubt_read_verified DEFINER fn.
--   5. Revokes the gate_app INSERT/UPDATE grants the forward migration
--      added.
--
-- NOTE: rollback restores the pre-fix (vulnerable) state. This is a clean
-- undo of the forward migration; re-applying the forward migration after
-- rollback is idempotent (all CREATE POLICY / CREATE FUNCTION statements
-- are preceded by their DROP / guard).
-- ============================================================================

BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION
      'security_011_class_doubt_fix_rollback: refusing to run on %',
      current_database();
  END IF;
END $g$;

-- 1. Drop the new verified write policies + fail-closed read policy
DROP POLICY IF EXISTS class_doubt_gate_app_write_verified
  ON public.class_doubt_escalations;
DROP POLICY IF EXISTS class_doubt_gate_app_update_verified
  ON public.class_doubt_escalations;
DROP POLICY IF EXISTS class_doubt_gate_app_read_failclosed
  ON public.class_doubt_escalations;

-- 2. Re-create the retired policies exactly as they were (pre-fix shape)
CREATE POLICY class_doubt_member_or_target_read
  ON public.class_doubt_escalations FOR SELECT TO PUBLIC
  USING ((asked_by = (NULLIF(current_setting('app.user_id', true), ''))::uuid)
         OR (publish_to_class = true)
         OR (target_role = NULLIF(current_setting('app.role', true), '')));

CREATE POLICY class_doubt_write_all
  ON public.class_doubt_escalations FOR ALL TO PUBLIC
  USING (true) WITH CHECK (true);

-- 3. Re-create the Phase 3 verified-read policy (gate_app)
CREATE POLICY class_doubt_escalations_gate_app_verified_read
  ON public.class_doubt_escalations FOR SELECT TO gate_app
  USING (current_setting('app.auth_verified', true) = '1');

-- 4. Drop the trusted read fn
DROP FUNCTION IF EXISTS public.class_doubt_read_verified(text);

-- 5. Revoke the gate_app write grants
REVOKE INSERT, UPDATE ON public.class_doubt_escalations FROM gate_app;

COMMIT;

-- ============================================================================
-- Postconditions (run as supabase_admin after rollback):
--   SELECT policyname, cmd, roles::text
--     FROM pg_policies
--    WHERE schemaname = 'public'
--      AND tablename = 'class_doubt_escalations'
--    ORDER BY policyname;
--   -> class_doubt_member_or_target_read         SELECT {public}
--   -> class_doubt_write_all                     ALL    {public}
--   -> class_doubt_escalations_gate_app_verified_read SELECT {gate_app}
--   (the three new policies from the forward migration are gone.)
--
--   SELECT has_function_privilege('gate_app',
--     'public.class_doubt_read_verified(text)', 'EXECUTE') AS fn_gone;
--   -> (no row / error) — fn dropped
--
--   SELECT
--     has_table_privilege('gate_app', 'class_doubt_escalations', 'INSERT')
--     || '/' ||
--     has_table_privilege('gate_app', 'class_doubt_escalations', 'UPDATE')
--     AS gate_app_acl;
--   -> f/f (grants revoked; back to pre-fix ACL)
-- ============================================================================
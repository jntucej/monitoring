-- security_006_pool_hygiene_rollback.sql
-- Rollback M6: drop gate_reset_identity and restore the original
-- single-line auth.uid() body (which trusts request.jwt.claim.sub alone).
--
-- DOCUMENTED TRADE-OFF: restoring the original auth.uid() re-introduces the
-- GUC-trust defect (a caller can forge request.jwt.claim.sub). This rollback
-- is strictly for undoing M6 and reverting to the pre-migration state; it is
-- NOT a security improvement. Re-apply security_006 to re-harden.
BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_006_rollback: refusing to run on %', current_database();
  END IF;
END $g$;

REVOKE EXECUTE ON FUNCTION public.gate_reset_identity() FROM PUBLIC;
DROP FUNCTION IF EXISTS public.gate_reset_identity();

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $f$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$f$;

COMMIT;

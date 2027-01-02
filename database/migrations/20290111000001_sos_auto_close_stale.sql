-- 20261224000001_sos_auto_close_stale.sql
-- Auto-close stale 'escalated' SOS rows so they cannot permanently block
-- the S5 preflight (fail-closed guard). A row in 'escalated' with no
-- status change for 48h is treated as an abandoned escalation and
-- resolved automatically. The updated_at column tracks the last status
-- change via trigger.

BEGIN;

ALTER TABLE public.sos_requests
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.sos_requests_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $BODY$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$BODY$;

DROP TRIGGER IF EXISTS trg_sos_requests_touch_updated_at ON public.sos_requests;
CREATE TRIGGER trg_sos_requests_touch_updated_at
  BEFORE UPDATE ON public.sos_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.sos_requests_touch_updated_at();

CREATE OR REPLACE FUNCTION public.sos_auto_close_stale()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $BODY$
DECLARE n integer;
BEGIN
  UPDATE public.sos_requests
     SET status = 'resolved', resolved_at = now()
   WHERE status = 'escalated'
     AND updated_at < now() - INTERVAL '48 hours';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$BODY$;

REVOKE EXECUTE ON FUNCTION public.sos_auto_close_stale() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sos_auto_close_stale() TO postgres;
COMMIT;

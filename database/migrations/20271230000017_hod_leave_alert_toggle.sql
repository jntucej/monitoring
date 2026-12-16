-- 20271230000017_hod_leave_alert_toggle.sql
-- Adds the `hod_leave_alert_enabled` toggle (default OFF) to the CAMPUS
-- facilities config so the HOD absence-with-leave alert can be gated.
-- Idempotent: only adds the key when missing.

BEGIN;

DO $$
DECLARE
  cfg JSONB;
BEGIN
  SELECT config INTO cfg
    FROM public.facilities
   WHERE facility_code = 'CAMPUS' AND is_active
   LIMIT 1;

  IF cfg IS NOT NULL AND NOT (cfg ? 'hod_leave_alert_enabled') THEN
    UPDATE public.facilities
       SET config = config || '{"hod_leave_alert_enabled": false}'::jsonb
     WHERE facility_code = 'CAMPUS' AND is_active;
  END IF;
END
$$;

COMMIT;

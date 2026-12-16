-- 20271230000018_hod_alert_prefs.sql
-- Per-HOD opt-in for absence-with-leave alerts (default off).
--
-- The admin channel gate (facilities[CAMPUS].config.hod_leave_alert_enabled)
-- is a kill-switch for the whole feature. This table is the individual HOD's
-- choice within that: even when the channel is on, an HOD only receives the
-- alert if they have opted in here. Default = off (no row = opted out).

BEGIN;

CREATE TABLE IF NOT EXISTS public.hod_alert_prefs (
  user_id     UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  role        TEXT NOT NULL DEFAULT 'hod',
  leave_alerts BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hod_alert_prefs_user ON public.hod_alert_prefs(user_id);

COMMENT ON TABLE public.hod_alert_prefs IS
  'Per-role alert preferences. An HOD only receives absence.leave_covered '
  'notifications if (a) the admin channel gate is ON AND (b) their row has '
  'leave_alerts = TRUE. Absence of a row = opted out (default off).';

COMMIT;

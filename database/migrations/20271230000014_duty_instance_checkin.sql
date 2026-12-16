-- Duty instance check-in / check-out (actual attendance on shift).
--
-- Until now, duty_hours was GENERATED from the scheduled window
-- (ends_at - starts_at), so hours-by-caretaker stats reported ROSTERED time,
-- not worked time. These columns record when the caretaker actually marked
-- themselves in/out; the API prefers them for worked-hours reporting and
-- falls back to the scheduled window when absent (existing rows).

BEGIN;

ALTER TABLE public.duty_instances
  ADD COLUMN IF NOT EXISTS checked_in_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS checked_out_at TIMESTAMPTZ;

COMMENT ON COLUMN public.duty_instances.checked_in_at IS
  'When the assigned caretaker marked shift start (kind:"checkin"). NULL until checked in.';
COMMENT ON COLUMN public.duty_instances.checked_out_at IS
  'When the assigned caretaker marked shift end (kind:"checkout"). NULL until checked out.';

COMMIT;

-- 20280617000001_announcement_expiry_photo.sql
-- Gate-pass/announcements rework: add expiry + photo to classic announcements.
-- Idempotent: safe to re-run.

ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS photo_url TEXT;

COMMENT ON COLUMN public.announcements.expires_at IS
  'Reader-side visibility cutoff — enforced by /api/announcements/active.';
COMMENT ON COLUMN public.announcements.photo_url IS
  'Optional photo URL surfaced with the announcement in reader UIs.';

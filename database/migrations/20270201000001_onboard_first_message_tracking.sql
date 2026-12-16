-- 20270201000001_onboard_first_message_tracking.sql
-- ============================================================================
-- Purpose: Track when the first onboarding message has been sent to a user
--          via Telegram, so existing/imported users can be targeted for
--          one-time onboarding outreach.
--
-- Adds:
--   users.first_onboard_message_sent  TIMESTAMPTZ  (NULL = not yet sent)
--
-- Backfill strategy:
--   - Users who already have telegram_verified_at set are considered to have
--     received their first onboarding message → mark them as sent.
--   - All other users remain NULL (eligible for one-time outreach).
-- ============================================================================

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS first_onboard_message_sent TIMESTAMPTZ;

-- Users who already verified their Telegram account have effectively
-- completed the onboarding handshake — mark their first message as sent
-- so they are excluded from the one-time outreach sweep.
UPDATE public.users
   SET first_onboard_message_sent = COALESCE(telegram_verified_at, NOW())
 WHERE first_onboard_message_sent IS NULL
   AND telegram_verified_at IS NOT NULL;

-- Partial index to keep outreach scans fast (only NULL rows are the target).
CREATE INDEX IF NOT EXISTS idx_users_first_onboard_pending
  ON public.users (first_onboard_message_sent)
 WHERE first_onboard_message_sent IS NULL;

COMMIT;
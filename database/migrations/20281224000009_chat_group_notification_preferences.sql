-- 20281224000008_chat_group_notification_preferences.sql
-- Per-user, per-group notification preferences for the Student Communication Hub.
--
-- A student configures each of the three group categories independently:
--
--   notification_mode  'all'       notify on every new group message
--                    'highlights'  notify only for @mentions, replies to the
--                                  user's own messages and important
--                                  announcements
--                    'silent'      no ordinary notifications; unread counts
--                                  keep updating; the group shows a muted icon
--   mute_until         server-authoritative expiry. NULL = muted indefinitely
--                     (until the user manually restores it). When set, the
--                     effective mode for ordinary messages is 'silent' until
--                     the timestamp passes; the preferred mode is kept in
--                     notification_mode and restored automatically — no
--                     client-side timer is trusted.
--   mention_policy     'notify' (default) @mentions still fire a notification
--                     even when the group is muted; 'silent' mutes everything.
--
-- Only (user_id, group_id) rows for active memberships are ever written;
-- deleting a membership cascades. The table is the single source of truth
-- read by both the API and the SSE notification fan-out.
--
-- Additive: CREATE TABLE IF NOT EXISTS, no rewrites, no destructive changes.

BEGIN;

CREATE TABLE IF NOT EXISTS public.chat_group_notification_preferences (
  user_id            UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  group_id           UUID NOT NULL REFERENCES public.chat_groups(id) ON DELETE CASCADE,
  notification_mode  TEXT NOT NULL DEFAULT 'all'
                    CHECK (notification_mode IN ('all', 'highlights', 'silent')),
  mute_until         TIMESTAMPTZ,
  mention_policy     TEXT NOT NULL DEFAULT 'notify'
                    CHECK (mention_policy IN ('notify', 'silent')),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, group_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_group_notif_prefs_user
  ON public.chat_group_notification_preferences (user_id);

CREATE INDEX IF NOT EXISTS idx_chat_group_notif_prefs_group
  ON public.chat_group_notification_preferences (group_id);

-- RLS: users manage only their own preferences; the app role (which sets
-- app.user_id on every request) is a member of the groups it writes rows
-- for, so the membership-join read below stays inside the trusted context.
ALTER TABLE public.chat_group_notification_preferences ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = 'chat_group_notification_preferences'
       AND policyname = 'chat_group_notif_prefs_self'
  ) THEN
    CREATE POLICY chat_group_notif_prefs_self
      ON public.chat_group_notification_preferences
      FOR ALL
      USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
      WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);
  END IF;
END $$;

COMMIT;

-- 20271231000006_notifications_recipient_combo_check.sql
--
-- Enforces the recipient data model that migration 004 made possible:
--   user / parent recipients -> recipient_id must be present (a real user id)
--   role / department / all  -> recipient_id may be NULL (role-level) but
--                                existing rows store the role name (e.g. 'hod')
--                                as a human-readable recipient_id, so the
--                                constraint is NOT recipient_id IS NULL — it
--                                only enforces that user/parent rows carry
--                                a non-empty recipient_id.
--
-- This protects against a user-type row silently being created with a NULL
-- recipient_id, which would break every recipient_id = $1 consumer.
--
-- Idempotent: DROP before ADD. Non-destructive: existing prod rows already
-- satisfy the predicate (user rows have a real id; role rows have a role name).

BEGIN;

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_recipient_combo_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_recipient_combo_check CHECK (
    recipient_type NOT IN ('user', 'parent')
    OR
    recipient_id IS NOT NULL AND length(recipient_id) > 0
  );

COMMIT;

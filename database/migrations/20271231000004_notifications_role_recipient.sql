-- 20271231000004_notifications_role_recipient.sql
--
-- Repair R1 + R2: notifications.role-recipient inserts fail because
-- `id` is NOT NULL with no default, and `recipient_id` is NOT NULL even
-- when the recipient is a role (recipient_type = 'role'), not a specific user.
--
-- Before state:
--   id           TEXT NOT NULL            (no default)
--   recipient_id TEXT NOT NULL
--
-- After state:
--   id           TEXT NOT NULL DEFAULT gen_random_uuid()::text
--   recipient_id TEXT NULL               (nullable for role/department/all recipients)
--
-- Semantics preserved:
--   - 'user' / 'parent' recipients still carry a real user id in recipient_id.
--   - 'role' / 'department' / 'all' recipients now legitimately carry NULL
--     (no sentinel value — the recipient_type column already disambiguates).
--   - All existing INSERT paths that supply `id` explicitly are unaffected
--     (DEFAULT only fills omitted columns).
--   - All existing consumers that filter by recipient_id = <value> are
--     unaffected (NULL rows simply don't match equality, which is correct:
--     a role notification belongs to a role, not to a specific user).
--
-- Idempotent: re-running is a no-op.
-- Non-destructive: no data is modified or deleted.

BEGIN;

-- 1. Give `id` a server-side default so role-level inserts that omit it
--    are accepted. The default is a text-form UUID (table column is TEXT).
ALTER TABLE public.notifications
  ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;

-- 2. Backfill any existing NULL ids (defensive — should be zero rows).
UPDATE public.notifications
   SET id = gen_random_uuid()::text
 WHERE id IS NULL;

-- 3. Relax recipient_id to nullable so role/department/all recipients
--    can be stored without a user id.
ALTER TABLE public.notifications
  ALTER COLUMN recipient_id DROP NOT NULL;

COMMIT;

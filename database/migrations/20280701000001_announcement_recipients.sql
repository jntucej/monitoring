-- Migration: announcement_recipients (enterprise targeting)
-- Links announcements to specific recipients with delivery/read/ack timestamps.
-- Supports: role-level, department-level, class-level, and individual user targeting.

BEGIN;

CREATE TABLE IF NOT EXISTS public.announcement_recipients (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id   VARCHAR(100) NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  delivery_status   TEXT NOT NULL DEFAULT 'pending'
                    CHECK (delivery_status IN ('pending','delivered','failed')),
  delivered_at      TIMESTAMPTZ,
  read_at           TIMESTAMPTZ,
  acknowledged_at   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (announcement_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_announcement_recipients_user
  ON public.announcement_recipients(user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_announcement_recipients_announcement
  ON public.announcement_recipients(announcement_id, delivery_status);

-- Add targeting columns to announcements table
ALTER TABLE public.announcements
  ADD COLUMN IF NOT EXISTS target_roles TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_departments TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_classes TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS target_users UUID[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS require_acknowledgement BOOLEAN NOT NULL DEFAULT false;

-- RLS
ALTER TABLE public.announcement_recipients ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'announcement_recipients'
      AND policyname = 'users_read_own_recipients'
  ) THEN
    CREATE POLICY users_read_own_recipients
      ON public.announcement_recipients
      FOR SELECT
      USING (auth.uid() = user_id);
  END IF;
END $$;

COMMIT;

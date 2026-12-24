-- ============================================================================
-- Migration: 20281224000010_circulars_and_announcements.sql
-- Purpose: Add announcement/circular acknowledgement tracking for staff.
--          Tracks which staff have acknowledged which announcements/circulars
--          along with acknowledgement timestamp and optional notes.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.announcement_acknowledgements (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  announcement_id   VARCHAR(100) NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  staff_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  acknowledged_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acknowledgement_note TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (announcement_id, staff_id)
);

CREATE INDEX IF NOT EXISTS idx_announcement_ack_staff_status
  ON public.announcement_acknowledgements(staff_id, acknowledged_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcement_ack_announcement
  ON public.announcement_acknowledgements(announcement_id);

ALTER TABLE public.announcement_acknowledgements ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'announcement_acknowledgements'
      AND policyname = 'staff_ack_own_insert'
  ) THEN
    CREATE POLICY staff_ack_own_insert
      ON public.announcement_acknowledgements
      FOR INSERT
      WITH CHECK (auth.uid() = staff_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'announcement_acknowledgements'
      AND policyname = 'staff_ack_own_read'
  ) THEN
    CREATE POLICY staff_ack_own_read
      ON public.announcement_acknowledgements
      FOR SELECT
      USING (auth.uid() = staff_id);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.handle_announcement_acknowledgements_updated()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_announcement_acknowledgements_updated
  ON public.announcement_acknowledgements;
CREATE TRIGGER trigger_announcement_acknowledgements_updated
  BEFORE UPDATE ON public.announcement_acknowledgements
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_announcement_acknowledgements_updated();

COMMIT;

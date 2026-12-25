-- Migration: 20281224000006_staff_operations_movement_columns.sql
-- Purpose: Extend public.movement_logs with columns needed by the Staff
--          Operations Management System (check-in/check-out, missed-scan
--          corrections, workplace/duty tracking, attendance audit trail).
--
-- Existing columns retained and never altered:
--   id, user_id, direction, reason, location_id, location_name, operator_id,
--   operator_name, timestamp, is_manual, is_correction, original_log_id,
--   correction_reason
--
-- New columns are additive only, so existing gate/scan code keeps working.
-- All new columns are nullable to avoid NOT NULL violations on legacy rows.
--
BEGIN;

-- ── event_type: semantic kind of movement event ─────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'event_type'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN event_type TEXT;
  END IF;
END $$;

-- ── server_received_at: when the server actually received the event ─────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'server_received_at'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN server_received_at TIMESTAMPTZ DEFAULT NOW();
  END IF;
END $$;

-- ── verification_status: verified / unverified / pending ────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'verification_status'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN verification_status TEXT;
  END IF;
END $$;

-- ── verification_method: how the event was verified ─────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'verification_method'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN verification_method TEXT;
  END IF;
END $$;

-- ── device_id: originating device (gate reader, mobile app, etc.) ───────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'device_id'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN device_id UUID;
  END IF;
END $$;

-- ── geo: optional GPS coordinates + accuracy ────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'geo'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN geo JSONB;
  END IF;
END $$;

-- ── photo_url: optional photo capture URL ───────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'photo_url'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN photo_url TEXT;
  END IF;
END $$;

-- ── purpose_code: categorization of why the movement happened ───────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'purpose_code'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN purpose_code TEXT;
  END IF;
END $$;

-- ── outcome: processing outcome ─────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'outcome'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN outcome TEXT;
  END IF;
END $$;

-- ── meta: free-form JSON metadata (client_event_id etc.) ────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'movement_logs'
      AND column_name = 'meta'
  ) THEN
    ALTER TABLE public.movement_logs
      ADD COLUMN meta JSONB DEFAULT '{}'::jsonb;
  END IF;
END $$;

-- ── indexes for new staff-operations queries ────────────────────────────
CREATE INDEX IF NOT EXISTS idx_movement_logs_event_type
  ON public.movement_logs (event_type);
CREATE INDEX IF NOT EXISTS idx_movement_logs_verification_status
  ON public.movement_logs (verification_status);
CREATE INDEX IF NOT EXISTS idx_movement_logs_device_id
  ON public.movement_logs (device_id);

-- ── RLS: staff can insert their own movement_logs ───────────────────────
-- Existing insert policy (mlog_insert_staff) grants operator/admin/warden.
-- Add a staff-own insert policy so staff can record check-in/check-out.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'movement_logs'
      AND policyname = 'mlog_insert_staff_own'
  ) THEN
    CREATE POLICY mlog_insert_staff_own ON public.movement_logs
      FOR INSERT TO authenticated
      WITH CHECK (user_id = current_setting('app.current_user_id', true)::uuid);
  END IF;
END $$;

-- ── register migration ──────────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20281224000006',
  '20281224000006_staff_operations_movement_columns.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

COMMIT;

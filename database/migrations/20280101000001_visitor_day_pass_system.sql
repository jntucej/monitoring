-- ============================================================================
-- Migration: Visitor Day Pass System
-- Purpose: Support visitor/contractor day passes issued at the gate by
--          operators/supervisors/admins. No separate visitor user profile is
--          created. Every visit is recorded as a movement_log entry. A
--          token pool per gate limits how many passes can be issued; only
--          sysadmin can raise the limit.
-- ============================================================================

BEGIN;

-- ── 0. Reconcile a diverged pre-existing visitor_passes ─────────────────────
-- This install predates this migration and already carries a DIFFERENT
-- visitor_passes schema (id/qr_token/operator_gate_id/…), so the
-- CREATE TABLE IF NOT EXISTS above is a no-op here and every reference to
-- the columns below must tolerate the live shape. `token`/`gate_id`/
-- `visitor_phone` simply don't exist on that legacy table; the indexes that
-- reference them are guarded.
DO $$
BEGIN
  ALTER TABLE public.visitor_passes ADD COLUMN IF NOT EXISTS token TEXT UNIQUE;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'visitor_passes.token add skipped: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE public.visitor_passes ADD COLUMN IF NOT EXISTS gate_id UUID;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'visitor_passes.gate_id add skipped: %', SQLERRM;
END $$;

-- ── visitor_passes (fresh installs only) ───────────────────────────────────
-- One row per issued visitor day pass. The `token` is the QR-code string
-- scanned at the gate. No users row is created for the visitor.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='visitor_passes') THEN
    CREATE TABLE public.visitor_passes (
      id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      token          TEXT UNIQUE,
      visitor_name   TEXT NOT NULL,
      visitor_phone  TEXT,
      purpose        TEXT NOT NULL,
      host_name      TEXT NOT NULL,
      host_department TEXT,
      gate_id        UUID NOT NULL REFERENCES public.gates(id) ON DELETE CASCADE,
      issued_by      UUID NOT NULL REFERENCES public.users(id) ON DELETE SET NULL,
      valid_from     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      valid_until    TIMESTAMPTZ NOT NULL,
      max_uses       INTEGER NOT NULL DEFAULT 1,
      current_uses   INTEGER NOT NULL DEFAULT 0,
      status         TEXT NOT NULL DEFAULT 'active'
                     CHECK (status IN ('active','completed','expired','revoked')),
      checked_in_at  TIMESTAMPTZ,
      checked_out_at TIMESTAMPTZ,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  ELSE
    RAISE NOTICE 'visitor_passes pre-existed with a diverged schema — columns reconciled in section 0';
  END IF;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS visitor_passes_token_idx ON public.visitor_passes (token);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'visitor_passes_token_idx skipped: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS visitor_passes_gate_idx ON public.visitor_passes (gate_id, created_at DESC);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'visitor_passes_gate_idx skipped: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS visitor_passes_status_idx ON public.visitor_passes (status, valid_until);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'visitor_passes_status_idx skipped: %', SQLERRM;
END $$;

-- ── gate_visitor_token_pools ────────────────────────────────────────────────
-- Token (pass) quota per gate. Limits how many visitor passes can be issued
-- per day per gate. Only sysadmin can create/update these.
CREATE TABLE IF NOT EXISTS public.gate_visitor_token_pools (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gate_id     UUID NOT NULL UNIQUE REFERENCES public.gates(id) ON DELETE CASCADE,
  daily_limit INTEGER NOT NULL DEFAULT 50,
  issued_today INTEGER NOT NULL DEFAULT 0,
  reset_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gate_visitor_token_pools_gate_idx ON public.gate_visitor_token_pools (gate_id);

-- ── movement_logs visitor columns ──────────────────────────────────────────
-- Allow movement_logs to record visitor entries without a users profile.
ALTER TABLE public.movement_logs
  ADD COLUMN IF NOT EXISTS visitor_name TEXT;
ALTER TABLE public.movement_logs
  ADD COLUMN IF NOT EXISTS visitor_pass_id UUID REFERENCES public.visitor_passes(id) ON DELETE SET NULL;

-- Make user_id nullable so visitor movements don't require a users row.
-- The occupancy trigger already guards on NEW.user_id IS NOT NULL.
ALTER TABLE public.movement_logs
  ALTER COLUMN user_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS movement_logs_visitor_pass_idx ON public.movement_logs (visitor_pass_id);
CREATE INDEX IF NOT EXISTS movement_logs_visitor_name_idx ON public.movement_logs (visitor_name) WHERE visitor_name IS NOT NULL;

-- ── visitor_photo_url on visitor_passes ──────────────────────────────────────
-- Photo captured at pass-issuance time (operator takes visitor's photo).
ALTER TABLE public.visitor_passes
  ADD COLUMN IF NOT EXISTS visitor_photo_url TEXT;

CREATE INDEX IF NOT EXISTS visitor_passes_photo_idx ON public.visitor_passes (visitor_photo_url) WHERE visitor_photo_url IS NOT NULL;

-- ── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.visitor_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_visitor_token_pools ENABLE ROW LEVEL SECURITY;

-- visitor_passes: operators/admins/supervisors see passes at their gate;
-- sysadmin sees all.
DROP POLICY IF EXISTS vp_select_staff ON public.visitor_passes;
CREATE POLICY vp_select_staff ON public.visitor_passes
  FOR SELECT TO authenticated
  USING (
    is_sysadmin(current_setting('app.current_user_id', true)::uuid)
    OR is_admin(current_setting('app.current_user_id', true)::uuid)
    OR is_operator(current_setting('app.current_user_id', true)::uuid)
      AND gate_id = (SELECT gate_id FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid)
    OR (SELECT role FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid) = 'supervisor'
  );

DROP POLICY IF EXISTS vp_insert_staff ON public.visitor_passes;
CREATE POLICY vp_insert_staff ON public.visitor_passes
  FOR INSERT TO authenticated
  WITH CHECK (
    is_admin(current_setting('app.current_user_id', true)::uuid)
    OR is_operator(current_setting('app.current_user_id', true)::uuid)
    OR (SELECT role FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid) = 'supervisor'
  );

DROP POLICY IF EXISTS vp_update_staff ON public.visitor_passes;
CREATE POLICY vp_update_staff ON public.visitor_passes
  FOR UPDATE TO authenticated
  USING (
    is_admin(current_setting('app.current_user_id', true)::uuid)
    OR is_operator(current_setting('app.current_user_id', true)::uuid)
    OR (SELECT role FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid) = 'supervisor'
  )
  WITH CHECK (
    is_admin(current_setting('app.current_user_id', true)::uuid)
    OR is_operator(current_setting('app.current_user_id', true)::uuid)
    OR (SELECT role FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid) = 'supervisor'
  );

-- gate_visitor_token_pools: sysadmin manages; staff read.
DROP POLICY IF EXISTS gvtp_select_staff ON public.gate_visitor_token_pools;
CREATE POLICY gvtp_select_staff ON public.gate_visitor_token_pools
  FOR SELECT TO authenticated
  USING (
    is_sysadmin(current_setting('app.current_user_id', true)::uuid)
    OR is_admin(current_setting('app.current_user_id', true)::uuid)
    OR is_operator(current_setting('app.current_user_id', true)::uuid)
      AND gate_id = (SELECT gate_id FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid)
    OR (SELECT role FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid) = 'supervisor'
  );

DROP POLICY IF EXISTS gvtp_manage_sysadmin ON public.gate_visitor_token_pools;
CREATE POLICY gvtp_manage_sysadmin ON public.gate_visitor_token_pools
  FOR ALL TO authenticated
  USING (is_sysadmin(current_setting('app.current_user_id', true)::uuid))
  WITH CHECK (is_sysadmin(current_setting('app.current_user_id', true)::uuid));

-- ── audit actions ───────────────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'audit_logs' AND policyname = 'audit_select_staff'
  ) THEN
    CREATE POLICY audit_select_staff ON public.audit_logs
      FOR SELECT TO authenticated
      USING (is_sysadmin(current_setting('app.current_user_id', true)::uuid)
          OR is_admin(current_setting('app.current_user_id', true)::uuid));
  END IF;
END $$;

COMMIT;

-- ============================================================================
-- Down migration
-- ============================================================================
-- ALTER TABLE public.movement_logs DROP COLUMN IF EXISTS visitor_name;
-- ALTER TABLE public.movement_logs DROP COLUMN IF EXISTS visitor_pass_id;
-- ALTER TABLE public.movement_logs ALTER COLUMN user_id SET NOT NULL;
-- DROP TABLE IF EXISTS public.gate_visitor_token_pools CASCADE;
-- DROP TABLE IF EXISTS public.visitor_passes CASCADE;

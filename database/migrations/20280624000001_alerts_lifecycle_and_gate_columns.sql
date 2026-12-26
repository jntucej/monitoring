-- 20280624000001_alerts_lifecycle_and_gate_columns.sql
-- Additive, idempotent migration for the admin portal overhaul:
--   1. `public.alerts` table (canonical shape from database/schema.sql:197).
--      Deployment DBs built from migrations only were missing it, so
--      /api/admin/overview, /api/safety and the alerts pages silently
--      reported zero alerts. CREATE IF NOT EXISTS makes replay safe on
--      schema.sql-built DBs.
--   2. Alert lifecycle + visibility columns (status, ack/assign, escalation,
--      tier gates). `resolved` boolean remains the source of truth; `status`
--      tracks the workflow and is kept in sync by the API layer.
--   3. `locations.audience` — /api/admin/gates already SELECTs/INSERTs it
--      (src/app/api/admin/gates/route.ts) but no migration ever created it,
--      so the gates list + create 500'd with SQLSTATE 42703.
--   4. `gate_exceptions` lifecycle columns so the exceptions module can
--      review/assign/investigate/resolve real records instead of a read-only
--      view over movement_logs.
--   5. Widen the audit_logs_action_known CHECK with the new lifecycle
--      actions. Idempotent DO-block pattern (same as 20271230000015).

-- 1. Canonical alerts table -------------------------------------------------
CREATE TABLE IF NOT EXISTS public.alerts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity     TEXT NOT NULL CHECK (severity IN ('low','medium','high','critical')),
  title        TEXT NOT NULL,
  message      TEXT NOT NULL,
  location_id  UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  user_unique_id TEXT,
  timestamp    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved     BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_at  TIMESTAMPTZ,
  resolved_by  UUID REFERENCES public.users(id)
);

-- 2. Lifecycle + visibility columns -----------------------------------------
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'open'
  CHECK (status IN ('open','acknowledged','assigned','investigating','resolved','closed','dismissed'));
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS acknowledged_by UUID REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS escalation_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS resolution_note TEXT;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS dismissed_by UUID REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS dismissed_at TIMESTAMPTZ;
-- Tier/role visibility gates read by /api/alerts/[id] and /api/admin/alerts/stream.
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS min_tier TEXT;
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS visible_to_roles TEXT[];

CREATE INDEX IF NOT EXISTS idx_alerts_unresolved ON public.alerts (severity, timestamp DESC) WHERE resolved = FALSE;
CREATE INDEX IF NOT EXISTS idx_alerts_status ON public.alerts (status);

-- 3. locations.audience -------------------------------------------------------
ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS audience TEXT;

-- 4. gate_exceptions lifecycle (table was renamed to location_exceptions by
-- 20280120000001_rename_gates_to_locations.sql; use the live name).
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'open'
  CHECK (status IN ('open','reviewed','assigned','investigating','resolved','closed'));
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS escalated_to UUID REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMPTZ;
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES public.users(id) ON DELETE SET NULL;
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE public.location_exceptions ADD COLUMN IF NOT EXISTS root_cause TEXT;
CREATE INDEX IF NOT EXISTS idx_location_exceptions_status ON public.location_exceptions (status, created_at DESC);

-- 5. Audit action registry (idempotent widen) ---------------------------------
DO $$
DECLARE
  extra_actions TEXT[] := ARRAY[
    'ALERT_ACKNOWLEDGED',
    'ALERT_ESCALATED',
    'ALERT_DISMISSED',
    'ALERT_CLOSED',
    'EXCEPTION_REVIEWED',
    'EXCEPTION_ASSIGNED',
    'EXCEPTION_RESOLVED',
    'EXCEPTION_ESCALATED',
    'STUDENT_CLASS_ASSIGNED'
  ];
  cdef TEXT;
  lit  TEXT;
  extra TEXT;
  newdef TEXT;
BEGIN
  lit := '''';
  SELECT pg_get_constraintdef(c.oid) INTO cdef
    FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
   WHERE t.relname = 'audit_logs' AND c.conname = 'audit_logs_action_known' AND c.contype = 'c';

  IF cdef IS NULL THEN
    EXECUTE 'ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_action_known CHECK (
      action = ANY (ARRAY[' ||
      quote_literal(array_to_string(extra_actions, ', ')) ||
      ']::character varying))';
    RETURN;
  END IF;

  SELECT string_agg(lit || a || lit || '::character varying', ', ') INTO extra
    FROM unnest(extra_actions) a
   WHERE position(lit || a || lit || '::character varying' IN cdef) = 0;
  IF extra IS NULL THEN RETURN; END IF;

  newdef := replace(cdef, 'ARRAY[', 'ARRAY[' || extra || ',');
  IF newdef = cdef THEN RETURN; END IF;
  EXECUTE 'ALTER TABLE public.audit_logs DROP CONSTRAINT audit_logs_action_known';
  EXECUTE 'ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_action_known ' || newdef;
END
$$;

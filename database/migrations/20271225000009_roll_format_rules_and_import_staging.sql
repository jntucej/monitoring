-- ============================================================================
-- roll_format_rules + import staging tables
--
-- Purpose: replace the hardcoded student_details_roll_format_check regex
--   (^[0-9]{2}[A-Za-z]{2}(1A|5A|1D|1S)[0-9A-Za-z]{4}$) with a backend-driven,
--   admin-configurable roll/branch/year format table, and add the CSV-import
--   staging + atomic-commit pipeline so ONE bad row no longer rolls back the
--   whole batch.
--
-- Tables:
--   public.roll_format_rules   -- config: a roll-number pattern + segment map
--   public.import_batches      -- one CSV upload / validation pass
--   public.import_batch_rows   -- staged raw rows + validation result
--
-- This migration is replay-safe (IF NOT EXISTS / DO $$ guards) and idempotent.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. roll_format_rules — backend-configurable roll-number formats
--    Replaces the hardcoded regex with a data-driven rule set. The CHECK
--    constraint on student_details.roll stays for safety, but the import
--    validator consults this table first (the CHECK becomes a fallback, not
--    the primary gate).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roll_format_rules (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code         TEXT NOT NULL UNIQUE,            -- stable identifier, e.g. 'CCJ_BTECH_25_1A'
  description       TEXT,
  academic_year     SMALLINT,                        -- e.g. 2025
  regulation_code   TEXT,                            -- e.g. 'JJR23' / 'JJR27'
  program_code      TEXT,                            -- e.g. 'BTECH' / 'MTECH'
  branch_code       TEXT,                            -- nullable for institution-wide rules
  entry_type_code   TEXT,                            -- e.g. '1A' / '5A' / '1D' / '1S'
  admission_year    SMALLINT,
  year_of_study     SMALLINT,
  -- The pattern + a machine-readable segment map (where year/branch/entry/serial sit).
  pattern_regex     TEXT NOT NULL,
  example_roll      TEXT,
  segment_map       JSONB NOT NULL DEFAULT '{}',     -- {year:{start,len},dept:{...},entry:{...},serial:{...}}
  allowed_academic_statuses JSONB,                   -- e.g. ['ACTIVE','SUSPENDED']
  allowed_student_types     JSONB,                   -- e.g. ['HM','HF','DM','DF']
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_roll_format_rules_active
  ON public.roll_format_rules (rule_code) WHERE is_active;

-- RLS: rules are readable by all authenticated roles (config), writable only by
-- admin / sysadmin (the "Steward" tier per the existing privilege model).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.roll_format_rules'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.roll_format_rules ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

-- Postgres has no `CREATE POLICY IF NOT EXISTS`; drop-then-create is the
-- replay-safe pattern.
DROP POLICY IF EXISTS roll_format_rules_read_all ON public.roll_format_rules;
CREATE POLICY roll_format_rules_read_all
  ON public.roll_format_rules FOR SELECT
  USING (true);

DROP POLICY IF EXISTS roll_format_rules_admin_write ON public.roll_format_rules;
CREATE POLICY roll_format_rules_admin_write
  ON public.roll_format_rules FOR ALL
  USING (current_setting('app.role', true) IN ('admin','sysadmin'))
  WITH CHECK (current_setting('app.role', true) IN ('admin','sysadmin'));

GRANT SELECT ON public.roll_format_rules TO gate_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roll_format_rules TO postgres;

-- Seed the college's roll formats (the prompt's example: 25CC1A0101 style =
-- YY + CC(dept) + ENTRY(1A/5A/1D/1S) + 4-char serial). Admins can extend via
-- /api/admin/config/roll-formats without a code deploy.
INSERT INTO public.roll_format_rules
  (rule_code, description, academic_year, program_code, entry_type_code,
   pattern_regex, example_roll, segment_map, is_active)
VALUES
  ('CCJ_BTECH_1A', 'B.Tech regular, 1st-year A', 2025, 'BTECH', '1A',
   '^[0-9]{2}[A-Za-z]{2}(1A)[0-9A-Za-z]{4}$', '25CC1A0101',
   '{"year":{"start":0,"len":2},"dept":{"start":2,"len":2},"entry":{"start":4,"len":2},"serial":{"start":6,"len":4}}',
   true),
  ('CCJ_BTECH_5A', 'B.Tech lateral, 5th-yr A', 2025, 'BTECH', '5A',
   '^[0-9]{2}[A-Za-z]{2}(5A)[0-9A-Za-z]{4}$', '25CC5A0301',
   '{"year":{"start":0,"len":2},"dept":{"start":2,"len":2},"entry":{"start":4,"len":2},"serial":{"start":6,"len":4}}',
   true),
  ('CCJ_BTECH_1D', 'B.Tech day-scholar, 1st-yr D', 2025, 'BTECH', '1D',
   '^[0-9]{2}[A-Za-z]{2}(1D)[0-9A-Za-z]{4}$', '25CC1D0501',
   '{"year":{"start":0,"len":2},"dept":{"start":2,"len":2},"entry":{"start":4,"len":2},"serial":{"start":6,"len":4}}',
   true),
  ('CCJ_BTECH_1S', 'B.Tech sports, 1st-yr S', 2025, 'BTECH', '1S',
   '^[0-9]{2}[A-Za-z]{2}(1S)[0-9A-Za-z]{4}$', '25CC1S0401',
   '{"year":{"start":0,"len":2},"dept":{"start":2,"len":2},"entry":{"start":4,"len":2},"serial":{"start":6,"len":4}}',
   true)
ON CONFLICT (rule_code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2b. Replace the HARDCODED roll_format_check with a config-driven one.
--     The 20261227000002 migration shipped:
--       CHECK (roll IS NULL OR roll ~* '^[0-9]{2}[A-Za-z]{2}(1A|5A|1D|1S)[0-9A-Za-z]{4}$')
--     which rejects ANY entry-code not in that fixed list (e.g. '2A'), and is
--     exactly what caused the bulk-import rollback cascade: one row with a roll
--     matching a config rule but not the hardcoded list tripped the CHECK and
--     rolled back the whole transaction.
--
--     Fix: a plpgsql function roll_format_is_valid(roll) that consults the
--     active roll_format_rules rows. Adding a new rule in config instantly makes
--     its rolls DB-legal — zero code deploys. The CHECK is re-added NOT VALID
--     (the historical convention) so existing rows still load; the import
--     validator (roll-format-rules.ts) is the primary gate.
-- ----------------------------------------------------------------------------
-- Drop the existing CHECK constraint FIRST (it depends on the function, so the
-- function cannot be dropped while the CHECK references it). This is the step
-- that makes the migration replay-safe: a fresh DB has the hardcoded CHECK
-- from 20261227000002; a re-run has the config-driven CHECK we added below —
-- either way we drop it before touching the function.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'student_details_roll_format_check'
      AND conrelid = 'public.student_details'::regclass
  ) THEN
    ALTER TABLE public.student_details DROP CONSTRAINT student_details_roll_format_check;
  END IF;
END
$$;

DROP FUNCTION IF EXISTS public.roll_format_is_valid(text);
CREATE OR REPLACE FUNCTION public.roll_format_is_valid(roll text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT roll IS NULL OR EXISTS (
    SELECT 1 FROM public.roll_format_rules r
     WHERE r.is_active
       AND roll ~* r.pattern_regex
  );
$$;
COMMENT ON FUNCTION public.roll_format_is_valid(text) IS
  'Config-driven roll-format check: a roll is valid if it matches any ACTIVE '
  'roll_format_rules pattern. SECURITY DEFINER so the DB-level CHECK (run as the '
  'table owner) can read roll_format_rules regardless of the importing role. '
  'STABLE (reads a mutable config table), not IMMUTABLE.';

-- Re-add the config-driven CHECK, NOT VALID (to match the historical
-- convention and avoid blocking legacy rows).
ALTER TABLE public.student_details
  ADD CONSTRAINT student_details_roll_format_check
  CHECK (public.roll_format_is_valid(roll))
  NOT VALID;

-- ----------------------------------------------------------------------------
-- 3. import_batches + import_batch_rows — CSV staging + per-row validation
--    A batch is STAGED (raw rows captured) -> VALIDATED (per-row status +
--    derived year/branch) -> COMMITTED or PARTIAL_FAILED. Committing only
--    writes VALID (+ confirmed WARNING) rows via conflict-safe upserts, so one
--    bad row never rolls back the thousands of good ones.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.import_batches (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code        TEXT NOT NULL UNIQUE,
  uploaded_by       UUID REFERENCES public.users(id) ON DELETE SET NULL,
  source_filename   TEXT,
  rule_version_id   UUID,                            -- snapshot of the active rules at validation time
  total_rows        INTEGER NOT NULL DEFAULT 0,
  valid_rows        INTEGER NOT NULL DEFAULT 0,
  warning_rows      INTEGER NOT NULL DEFAULT 0,
  error_rows        INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'STAGED',  -- STAGED | VALIDATED | COMMITTED | PARTIAL_FAILED
  error_detail      JSONB,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  committed_at      TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.import_batch_rows (
  batch_id          UUID NOT NULL REFERENCES public.import_batches(id) ON DELETE CASCADE,
  row_no            INTEGER NOT NULL,
  raw_roll          TEXT,
  raw_payload       JSONB NOT NULL DEFAULT '{}',    -- the original CSV columns
  derived_year      SMALLINT,
  derived_branch    TEXT,
  derived_rule_code TEXT,
  validation_status TEXT NOT NULL DEFAULT 'VALID',  -- VALID | WARNING | ERROR
  validation_errors JSONB NOT NULL DEFAULT '[]',    -- [{field, code, message}]
  PRIMARY KEY (batch_id, row_no)
);

CREATE INDEX IF NOT EXISTS idx_import_batch_rows_status
  ON public.import_batch_rows (batch_id, validation_status);
CREATE INDEX IF NOT EXISTS idx_import_batch_rows_roll
  ON public.import_batch_rows (batch_id, raw_roll);

-- RLS: staging is admin/sysadmin-scoped (writes). Reads follow the same.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.import_batches'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.import_batches ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.import_batch_rows ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS import_batches_admin ON public.import_batches;
CREATE POLICY import_batches_admin
  ON public.import_batches FOR ALL
  USING (current_setting('app.role', true) IN ('admin','sysadmin')
         OR uploaded_by = (current_setting('app.user_id', true)::uuid))
  WITH CHECK (current_setting('app.role', true) IN ('admin','sysadmin'));

DROP POLICY IF EXISTS import_batch_rows_admin ON public.import_batch_rows;
CREATE POLICY import_batch_rows_admin
  ON public.import_batch_rows FOR ALL
  USING (current_setting('app.role', true) IN ('admin','sysadmin')
         OR EXISTS (
            SELECT 1 FROM public.import_batches b
            WHERE b.id = batch_id AND (b.uploaded_by = (current_setting('app.user_id', true)::uuid)
                                       OR current_setting('app.role', true) IN ('admin','sysadmin'))
         ))
  WITH CHECK (current_setting('app.role', true) IN ('admin','sysadmin'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_batches, public.import_batch_rows TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.import_batches, public.import_batch_rows TO gate_app;

-- ----------------------------------------------------------------------------
-- 3. Record the migration (schema_migrations column-aware, idempotent)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  has_filename BOOLEAN;
  has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'filename'
  ) INTO has_filename;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'checksum'
  ) INTO has_checksum;

  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20271225000009', '20271225000009_roll_format_rules_and_import_staging.sql', NOW(),
            md5('20271225000009_roll_format_rules_and_import_staging'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20271225000009', '20271225000009_roll_format_rules_and_import_staging.sql', NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20271225000009', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END
$$;

COMMIT;

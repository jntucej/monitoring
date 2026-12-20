-- ============================================================================
-- Migration: 20280102000001_role_registry_final_end_state.sql
-- Purpose: Finalize the role registry end-state after the warden→principal
--   consolidation (2026-11) and register the new read-only "learner" role.
--   Closes the role-discovery gaps: learner registration, warden cleanup,
--   and the SSO role-mapping / feature-flag config tables.
--
--   This is the NEW single owner of the consolidated end state. Older warden
--   migrations (20261125000001 … 20270101000017) remain in replay history and
--   replay harmlessly; this migration defines the final state.
--
--   Additive + replay-safe (IF NOT EXISTS / ON CONFLICT DO NOTHING).
--   It does NOT alter users or user_roles data; historical 'warden' rows keep
--   their value (they no longer satisfy the rebuilt CHECK — see note below).
-- ============================================================================

BEGIN;

-- 1. Rebuild users.role CHECK constraint: full valid set WITHOUT 'warden'
--    (warden consolidated into principal), WITH 'learner' added.
--    Every existing role string preserved verbatim; 'warden' dropped.
DO $$
DECLARE
  v_arr TEXT[] := ARRAY[
    'operator','admin','sysadmin','supervisor','guardian','parent','hod',
    'student','faculty','staff','worker','visitor','caretaker',
    'deputy_warden','hostel_manager','principal','vice_principal','oie',
    'exam_branch','exam_superintendent','mess_incharge','emo',
    'dean','chief_warden',
    'controller_examinations','addl_controller_academic',
    'addl_controller_results','addl_controller_automation',
    'hostel',
    -- committee roles
    'council','senate','board_of_studies','curricular_advisory','iqac',
    'academic_audit','anti_ragging_committee','grievance_committee',
    'timetable_committee','estate_committee',
    -- new read-only audience role
    'learner'
  ];
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
    EXECUTE format(
      'ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (role = ANY (%L))',
      v_arr
    );
  END IF;
END $$;

-- 2. Ensure 'warden' registry row is definitively inactive (defensive; it is
--    already FALSE via 20270101000004 but that migration sits before the
--    later 20271207000001 which did not touch is_active — re-assert here).
UPDATE public.config_roles_registry
   SET is_active = FALSE
 WHERE code = 'warden';

-- 3. Register the new read-only 'learner' audience role.
INSERT INTO public.config_roles_registry (code, display_name, is_privileged, is_super, is_active)
VALUES ('learner', 'Learner (read-only)', FALSE, FALSE, TRUE)
ON CONFLICT (code) DO NOTHING;

-- 4. config_sso_role_mapping: operator-editable mapping from an IdP (Keycloak
--   realm role / Google OIDC group) to an app role key. Used by the SSO
--   provisioning path (src/lib/sso-role-mapping.ts). Empty = opt-in; roles
--   always come from the app DB by default (identity→account mapping stays
--   concrete via keycloak_user_index + external_identities).
CREATE TABLE IF NOT EXISTS public.config_sso_role_mapping (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider    TEXT NOT NULL CHECK (provider IN ('keycloak','google','oidc')),
  idp_group   TEXT NOT NULL,          -- Keycloak realm role name / Google group / OIDC group
  role_key    TEXT NOT NULL,          -- one of the 29 app role keys
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_config_sso_role_mapping
  ON public.config_sso_role_mapping (provider, idp_group);
CREATE INDEX IF NOT EXISTS idx_config_sso_role_mapping_role
  ON public.config_sso_role_mapping (role_key);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.config_sso_role_mapping'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.config_sso_role_mapping ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;
DROP POLICY IF EXISTS config_sso_role_mapping_gate_app ON public.config_sso_role_mapping;
CREATE POLICY config_sso_role_mapping_gate_app
  ON public.config_sso_role_mapping FOR SELECT TO gate_app USING (true);

-- 5. config_feature_flags: operator-editable production feature-flag defaults.
--   Values documented in docs/env.production.example; operators override rows
--   without a code change. gate_app reads; app-side readers fall back to the
--   documented default when the row is absent.
CREATE TABLE IF NOT EXISTS public.config_feature_flags (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flag_key    TEXT NOT NULL UNIQUE,
  flag_value  TEXT NOT NULL,
  description TEXT,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_config_feature_flags_key
  ON public.config_feature_flags (flag_key);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.config_feature_flags'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.config_feature_flags ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;
DROP POLICY IF EXISTS config_feature_flags_gate_app ON public.config_feature_flags;
CREATE POLICY config_feature_flags_gate_app
  ON public.config_feature_flags FOR SELECT TO gate_app USING (true);

-- Seed the documented production defaults (mirrors docs/env.production.example).
INSERT INTO public.config_feature_flags (flag_key, flag_value, description) VALUES
  ('KIOSK_SESSION_REQUIRE_PIN',      'true',  'Require PIN for kiosk sessions when TRUSTED_KIOSK_IPS is unset'),
  ('TRUSTED_KIOSK_IPS',              '',      'Allowed kiosk client IPs (empty = require PIN)'),
  ('EXIT_FLOW_FAIL_OPEN',            'false', 'Exit flow fails closed (false) or open (true) on error'),
  ('NEXT_PUBLIC_ALLOW_MOCK_WS',      'false', 'Allow mock websockets in production'),
  ('ENABLE_MOCK_ANALYTICS',          'false', 'Enable synthetic mock analytics in production'),
  ('ALLOW_DEMO_ANALYTICS',           'false', 'Allow demo analytics'),
  ('ALLOW_MOCK_WS',                  'false', 'Allow mock WS transport')
ON CONFLICT (flag_key) DO NOTHING;

-- Self-record
DO $$
DECLARE
  has_filename BOOLEAN; has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='filename') INTO has_filename;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='checksum') INTO has_checksum;
  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20280102000001','20280102000001_role_registry_final_end_state.sql',NOW(),
            md5('20280102000001_role_registry_final_end_state'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20280102000001','20280102000001_role_registry_final_end_state.sql',NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20280102000001', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END $$;

COMMIT;

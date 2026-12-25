-- ============================================================================
-- Migration: 20281225000001_identity_assignments.sql
-- Purpose: Identity & Workspace Architecture foundation — assignment layer.
--   Adds user_assignments, appointments, teaching_assignments,
--   organizational_memberships, workspace_preferences. Backfills from
--   existing users.role / user_roles. Additive + replay-safe.
-- ============================================================================

BEGIN;

-- 1. user_assignments ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_assignments (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role          TEXT NOT NULL,
  scope_type    TEXT NOT NULL DEFAULT 'institution' CHECK (scope_type IN ('institution','campus','division','department','unit','course_offering')),
  scope_id      TEXT,
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active','expired','revoked','rejected')),
  valid_from    TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until   TIMESTAMPTZ,
  granted_by    UUID REFERENCES public.users(id),
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_by    UUID REFERENCES public.users(id),
  revoked_at    TIMESTAMPTZ,
  revoke_reason TEXT,
  approval_ref  TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_user_assignments_user ON public.user_assignments(user_id, status);
CREATE INDEX IF NOT EXISTS idx_user_assignments_scope ON public.user_assignments(scope_type, scope_id);
ALTER TABLE public.user_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_assignments_gate_app ON public.user_assignments;
CREATE POLICY user_assignments_gate_app ON public.user_assignments FOR ALL TO gate_app USING (true) WITH CHECK (true);

-- 2. appointments -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  appointment_type     TEXT NOT NULL,
  scope_type           TEXT NOT NULL DEFAULT 'department' CHECK (scope_type IN ('institution','campus','division','department','unit')),
  scope_id             TEXT,
  status               TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active','expired','revoked','rejected')),
  valid_from           TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until          TIMESTAMPTZ,
  appointing_authority UUID REFERENCES public.users(id),
  approval_ref         TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_appointments_user ON public.appointments(user_id, status);
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS appointments_gate_app ON public.appointments;
CREATE POLICY appointments_gate_app ON public.appointments FOR ALL TO gate_app USING (true) WITH CHECK (true);

-- 3. teaching_assignments -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teaching_assignments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  course_offering_id TEXT,
  scope_type        TEXT NOT NULL DEFAULT 'course_offering' CHECK (scope_type IN ('institution','campus','division','department','unit','course_offering')),
  scope_id          TEXT,
  role_in_course    TEXT NOT NULL DEFAULT 'instructor',
  valid_from        TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until       TIMESTAMPTZ,
  status            TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active','expired','revoked','rejected')),
  assigned_by       UUID REFERENCES public.users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_teaching_assignments_user ON public.teaching_assignments(user_id, status);
ALTER TABLE public.teaching_assignments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS teaching_assignments_gate_app ON public.teaching_assignments;
CREATE POLICY teaching_assignments_gate_app ON public.teaching_assignments FOR ALL TO gate_app USING (true) WITH CHECK (true);

-- 4. organizational_memberships ---------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizational_memberships (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  unit_id          TEXT,
  membership_type  TEXT NOT NULL DEFAULT 'member',
  scope_type       TEXT NOT NULL DEFAULT 'unit' CHECK (scope_type IN ('institution','campus','division','department','unit')),
  scope_id         TEXT,
  status           TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active','expired','revoked','rejected')),
  valid_from       TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_org_memberships_user ON public.organizational_memberships(user_id, status);
ALTER TABLE public.organizational_memberships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_memberships_gate_app ON public.organizational_memberships;
CREATE POLICY org_memberships_gate_app ON public.organizational_memberships FOR ALL TO gate_app USING (true) WITH CHECK (true);

-- 5. workspace_preferences ----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workspace_preferences (
  user_id              UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  preferred_workspace_id TEXT,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.workspace_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workspace_preferences_gate_app ON public.workspace_preferences;
CREATE POLICY workspace_preferences_gate_app ON public.workspace_preferences FOR ALL TO gate_app USING (true) WITH CHECK (true);

-- 6. Backfill: one active assignment per existing user from users.role -------
INSERT INTO public.user_assignments (user_id, role, scope_type, scope_id, status, valid_from, granted_at)
SELECT u.id, u.role, 'institution', NULL, 'active', COALESCE(u.created_at, now()), COALESCE(u.created_at, now())
FROM public.users u
WHERE u.role IS NOT NULL AND u.role <> ''
ON CONFLICT DO NOTHING;

-- Backfill multi-role users from user_roles junction (skip duplicates already inserted)
INSERT INTO public.user_assignments (user_id, role, scope_type, scope_id, status, valid_from, granted_at)
SELECT ur.user_id, ur.role, 'institution', NULL, 'active', COALESCE(ur.granted_at, now()), COALESCE(ur.granted_at, now())
FROM public.user_roles ur
WHERE NOT EXISTS (
  SELECT 1 FROM public.user_assignments ua
  WHERE ua.user_id = ur.user_id AND ua.role = ur.role
)
ON CONFLICT DO NOTHING;

-- 7. Self-record -------------------------------------------------------------
DO $$
DECLARE has_filename BOOLEAN; has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='filename') INTO has_filename;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='checksum') INTO has_checksum;
  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20281225000001','20281225000001_identity_assignments.sql',NOW(), md5('20281225000001_identity_assignments'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20281225000001','20281225000001_identity_assignments.sql',NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20281225000001', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END $$;

COMMIT;


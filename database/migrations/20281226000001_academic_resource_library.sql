-- ============================================================================
-- Migration: 20281226000001_academic_resource_library
-- Purpose: Academic Resource Library core schema.
-- Idempotent, additive.
-- ============================================================================

BEGIN;

-- Resource spaces: one per (class, subject) derived from classes + subjects + faculty_assignments
CREATE TABLE IF NOT EXISTS public.resource_spaces (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id        UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_code    VARCHAR(10) NOT NULL REFERENCES public.subjects(code) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (class_id, subject_code)
);
CREATE INDEX IF NOT EXISTS idx_resource_spaces_class ON public.resource_spaces(class_id);
CREATE INDEX IF NOT EXISTS idx_resource_spaces_subject ON public.resource_spaces(subject_code);

-- Curriculum units within a subject/class context
CREATE TABLE IF NOT EXISTS public.resource_units (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id        UUID NOT NULL REFERENCES public.resource_spaces(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_by      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resource_units_space ON public.resource_units(space_id);

-- Topics within units (or subject-wide when unit_id null)
CREATE TABLE IF NOT EXISTS public.resource_topics (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id        UUID NOT NULL REFERENCES public.resource_spaces(id) ON DELETE CASCADE,
  unit_id         UUID REFERENCES public.resource_units(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_by      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resource_topics_space ON public.resource_topics(space_id);
CREATE INDEX IF NOT EXISTS idx_resource_topics_unit ON public.resource_topics(unit_id);

-- Resources
CREATE TABLE IF NOT EXISTS public.resource_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  space_id        UUID NOT NULL REFERENCES public.resource_spaces(id) ON DELETE CASCADE,
  unit_id         UUID REFERENCES public.resource_units(id) ON DELETE SET NULL,
  topic_id        UUID REFERENCES public.resource_topics(id) ON DELETE SET NULL,
  category        TEXT NOT NULL DEFAULT 'Other',
  title           TEXT NOT NULL,
  description     TEXT,
  original_name   TEXT NOT NULL,
  storage_kind    TEXT NOT NULL,
  storage_path    TEXT NOT NULL,
  size_bytes      BIGINT NOT NULL DEFAULT 0,
  content_type    TEXT,
  sha256          TEXT NOT NULL,
  uploaded_by     UUID NOT NULL REFERENCES public.users(id) ON DELETE SET NULL,
  uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  upload_status   TEXT NOT NULL DEFAULT 'ready' CHECK (upload_status IN ('pending','processing','ready','failed'))
);
CREATE INDEX IF NOT EXISTS idx_resource_items_space ON public.resource_items(space_id);
CREATE INDEX IF NOT EXISTS idx_resource_items_unit ON public.resource_items(unit_id);
CREATE INDEX IF NOT EXISTS idx_resource_items_topic ON public.resource_items(topic_id);
CREATE INDEX IF NOT EXISTS idx_resource_items_sha ON public.resource_items(sha256);
 CREATE UNIQUE INDEX IF NOT EXISTS uq_resource_items_space_sha ON public.resource_items(space_id, sha256) WHERE is_active = TRUE;
 CREATE INDEX IF NOT EXISTS idx_resource_items_uploader ON public.resource_items(uploaded_by);

-- Permission policies
CREATE TABLE IF NOT EXISTS public.resource_permissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_type      TEXT NOT NULL CHECK (scope_type IN ('class','space','user')),
  scope_id        TEXT NOT NULL,
  user_id         UUID REFERENCES public.users(id) ON DELETE CASCADE,
  can_view        BOOLEAN NOT NULL DEFAULT TRUE,
  can_upload      BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit        BOOLEAN NOT NULL DEFAULT FALSE,
  can_move        BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete      BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_structure BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_permissions BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scope_type, scope_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_resource_perms_scope ON public.resource_permissions(scope_type, scope_id);
CREATE INDEX IF NOT EXISTS idx_resource_perms_user ON public.resource_permissions(user_id);

-- Resource categories (extensible; default set seeded on first read)
CREATE TABLE IF NOT EXISTS public.resource_categories (
  code          TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resource_categories_active ON public.resource_categories(is_active);

-- Audit events (minimal)
CREATE TABLE IF NOT EXISTS public.resource_audit_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id        UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action          TEXT NOT NULL,
  resource_id     UUID,
  details         JSONB,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resource_audit_created ON public.resource_audit_events(created_at);

COMMIT;

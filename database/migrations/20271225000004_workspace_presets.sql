-- Workspace presets for the SysAdmin Mission Control bento canvas (spec §1.1)
-- Persisted per user; each row is a named layout (Normal Ops / Exam Day / Incident Triage)
-- with widget ordering + visible/hidden flags, so a user's preferred bento
-- arrangement survives across devices.

CREATE TABLE IF NOT EXISTS public.sysadmin_workspace_presets (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  preset_key   TEXT NOT NULL,            -- 'normal_ops' | 'exam_day' | 'incident_triage' | custom
  preset_label TEXT NOT NULL,
  widget_order JSONB NOT NULL,           -- array of widget keys in display order
  hidden_widgets JSONB NOT NULL DEFAULT '{}',
  highlighted_widget TEXT,
  is_default   BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, preset_key)
);

CREATE INDEX IF NOT EXISTS idx_sysadmin_presets_user
  ON public.sysadmin_workspace_presets(user_id);

-- Seed the three canonical presets for the calling user (upsert).
-- Called explicitly by the API on first access per user; not a row-level trigger.

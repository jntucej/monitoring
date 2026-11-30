
-- Migration: 20271130000001_missing_kernel_tables.sql
-- Creates the 8 missing kernel/governance tables required by the
-- zero-hardcoding middleware & thin-kernel wiring map.

-- 1. rbac_roles — canonical role definitions + permissions
CREATE TABLE IF NOT EXISTS public.rbac_roles (
  code          TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL,
  description   TEXT,
  permissions   JSONB NOT NULL DEFAULT '[]',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. audit_trail — immutable governance audit (separate from audit_logs)
CREATE TABLE IF NOT EXISTS public.audit_trail (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  actor_id              UUID,
  actor_role            TEXT,
  action_key            TEXT NOT NULL,
  is_noted_audit        BOOLEAN NOT NULL DEFAULT FALSE,
  reason                TEXT,
  quorum_partner_ref    UUID,
  payload_snapshot      JSONB NOT NULL DEFAULT '{}',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_trail_action ON public.audit_trail (action_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_trail_actor ON public.audit_trail (actor_id, created_at DESC);

-- 3. academic_calendar
CREATE TABLE IF NOT EXISTS public.academic_calendar (
  id            TEXT PRIMARY KEY,
  tenant_id     UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  event_type    TEXT NOT NULL CHECK (event_type IN (
                  'SEMESTER_START','SEMESTER_END','PRE_EXAM_WINDOW','RESULT_PUBLISHED',
                  'HOLIDAY','EXAM_DAY','CLASS_RESCHECULE')),
  effective_at  TIMESTAMPTZ NOT NULL,
  metadata      JSONB NOT NULL DEFAULT '{}'
);

-- 4. agent_abstentions
CREATE TABLE IF NOT EXISTS public.agent_abstentions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  user_id         UUID,
  question        TEXT NOT NULL,
  abstention_type TEXT NOT NULL DEFAULT 'NO_ANSWER',
  cluster_id      UUID,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_abstentions_cluster ON public.agent_abstentions (cluster_id);

-- 5. unanswered_doubt_clusters
CREATE TABLE IF NOT EXISTS public.unanswered_doubt_clusters (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  theme           TEXT NOT NULL,
  sample_count    INT NOT NULL DEFAULT 0,
  cosine_avg      REAL,
  stage_1_role    TEXT,
  status          TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','RESOLVED','TOMBSTONED')),
  resolved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. knowledge_chunks
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  chunk_type          TEXT NOT NULL DEFAULT 'FACT',
  content             TEXT NOT NULL,
  source_ref          TEXT,
  confidence          REAL DEFAULT 1.0,
  tombstoned_at       TIMESTAMPTZ,
  superseded_by_ref   TEXT,
  embedding           VECTOR(1536),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_knowledge_active ON public.knowledge_chunks (tombstoned_at) WHERE tombstoned_at IS NULL;

-- 7. retention_archival_runs
CREATE TABLE IF NOT EXISTS public.retention_archival_runs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001',
  category        TEXT NOT NULL,
  rows_archived   INT NOT NULL DEFAULT 0,
  archived_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  r2_bucket       TEXT,
  r2_prefix       TEXT
);

-- 8. campus_topology
CREATE TABLE IF NOT EXISTS public.campus_topology (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL DEFAULT '00000000-0000-0000-0000-0000-000000000001',
  node_type       TEXT NOT NULL CHECK (node_type IN ('GATE','COURSE','BUILDING','HUB','NETWORK','SENSOR')),
  node_key        TEXT NOT NULL,
  parent_id       UUID REFERENCES public.campus_topology(id) ON DELETE SET NULL,
  config          JSONB NOT NULL DEFAULT '{}',
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, node_key)
);

-- RLS: grant gate_app access
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gate_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      public.rbac_roles, public.audit_trail, public.academic_calendar,
      public.agent_abstentions, public.unanswered_doubt_clusters,
      public.knowledge_chunks, public.retention_archival_runs,
      public.campus_topology TO gate_app;
  END IF;
END $$;

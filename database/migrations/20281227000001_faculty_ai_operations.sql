-- ============================================================================
-- Migration: 20281227000001_faculty_ai_operations
-- Purpose: Add tables for CEJOS Faculty AI Operations System.
--
--   faculty_missions        – persistent mission lifecycle for every faculty
--                              AI-assisted operation.
--   faculty_change_sets     – versioned change-sets bound to missions, with
--                              hash-based confirmation immutability.
--   faculty_uploaded_evidence – original uploaded evidence (photo, PDF, etc.)
--                              linked to missions.
--   faculty_ai_tool_calls   – audit log of every AI tool invocation.
--
-- Additive-only: every DDL is IF NOT EXISTS. No existing table is renamed
-- or dropped. RLS is enabled on all new tables.
-- ============================================================================

BEGIN;

-- ── faculty_missions ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculty_missions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id            UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  operation_type        TEXT NOT NULL,
  original_request      TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'REQUESTED'
                         CHECK (status IN (
                           'REQUESTED','PREPARING','VALIDATING',
                           'NEEDS_CORRECTION','AWAITING_CONFIRMATION',
                           'CONFIRMED','REJECTED','EXECUTING','VERIFYING',
                           'COMPLETED','FAILED','SAVED_FOR_LATER'
                         )),
  assignment_context    JSONB NOT NULL DEFAULT '{}',
  extracted_data        JSONB NOT NULL DEFAULT '{}',
  validation_results    JSONB NOT NULL DEFAULT '{}',
  proposed_changes      JSONB NOT NULL DEFAULT '{}',
  change_set_id         UUID,
  confirmation_identity UUID,
  confirmation_at       TIMESTAMPTZ,
  execution_tx_ref      TEXT,
  verification_status   TEXT DEFAULT 'pending'
                         CHECK (verification_status IN ('pending','verified','failed')),
  notification_status   TEXT DEFAULT 'pending',
  failure_info          JSONB DEFAULT '{}',
  source_evidence_ids   UUID[] DEFAULT '{}',
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_faculty_missions_faculty
  ON public.faculty_missions(faculty_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_faculty_missions_status
  ON public.faculty_missions(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_faculty_missions_operation
  ON public.faculty_missions(operation_type);

-- ── faculty_change_sets ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculty_change_sets (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id    UUID NOT NULL REFERENCES public.faculty_missions(id) ON DELETE CASCADE,
  version       INTEGER NOT NULL DEFAULT 1,
  change_hash   TEXT NOT NULL,
  changes       JSONB NOT NULL DEFAULT '{}',
  prior_version_id UUID REFERENCES public.faculty_change_sets(id),
  confirmed     BOOLEAN NOT NULL DEFAULT FALSE,
  confirmed_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  confirmed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (mission_id, version)
);

CREATE INDEX IF NOT EXISTS idx_faculty_change_sets_mission
  ON public.faculty_change_sets(mission_id, version DESC);

-- ── faculty_uploaded_evidence ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculty_uploaded_evidence (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id    UUID NOT NULL REFERENCES public.faculty_missions(id) ON DELETE CASCADE,
  file_name     TEXT NOT NULL,
  file_type     TEXT NOT NULL,
  file_size     BIGINT NOT NULL,
  storage_path  TEXT NOT NULL,
  ocr_result    JSONB DEFAULT '{}',
  page_refs     JSONB DEFAULT '{}',
  uploaded_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_faculty_evidence_mission
  ON public.faculty_uploaded_evidence(mission_id, uploaded_at DESC);

-- ── faculty_ai_tool_calls ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.faculty_ai_tool_calls (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id   UUID REFERENCES public.faculty_missions(id) ON DELETE SET NULL,
  tool_name    TEXT NOT NULL,
  input_args   JSONB NOT NULL DEFAULT '{}',
  result       JSONB,
  status       TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','ok','denied','error')),
  latency_ms   INTEGER,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_faculty_ai_tool_calls_mission
  ON public.faculty_ai_tool_calls(mission_id, created_at DESC);

-- ── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.faculty_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_change_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_uploaded_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_ai_tool_calls ENABLE ROW LEVEL SECURITY;

-- Faculty can see their own missions and related rows.
DROP POLICY IF EXISTS faculty_missions_own ON public.faculty_missions;
CREATE POLICY faculty_missions_own
  ON public.faculty_missions
  FOR ALL
  USING (auth.uid() = faculty_id);

DROP POLICY IF EXISTS faculty_change_sets_own ON public.faculty_change_sets;
CREATE POLICY faculty_change_sets_own
  ON public.faculty_change_sets
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.faculty_missions fm
      WHERE fm.id = faculty_change_sets.mission_id
        AND fm.faculty_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS faculty_uploaded_evidence_own ON public.faculty_uploaded_evidence;
CREATE POLICY faculty_uploaded_evidence_own
  ON public.faculty_uploaded_evidence
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.faculty_missions fm
      WHERE fm.id = faculty_uploaded_evidence.mission_id
        AND fm.faculty_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS faculty_ai_tool_calls_own ON public.faculty_ai_tool_calls;
CREATE POLICY faculty_ai_tool_calls_own
  ON public.faculty_ai_tool_calls
  FOR ALL
  USING (
    mission_id IS NULL OR EXISTS (
      SELECT 1 FROM public.faculty_missions fm
      WHERE fm.id = faculty_ai_tool_calls.mission_id
        AND fm.faculty_id = auth.uid()
    )
  );

-- ── Audit trigger ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.handle_faculty_missions_updated()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_faculty_missions_updated ON public.faculty_missions;
CREATE TRIGGER trg_faculty_missions_updated
  BEFORE UPDATE ON public.faculty_missions
  FOR EACH ROW EXECUTE FUNCTION public.handle_faculty_missions_updated();

COMMIT;

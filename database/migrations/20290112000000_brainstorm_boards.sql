-- ============================================================================
-- CEJ Studio Brainstorm Canvas — server-side board persistence.
--
-- Replaces the client-only React Flow board with one durable board row read
-- and written through /api/sysadmin/brainstorm. Nodes and edges are stored as
-- JSONB exactly as the canvas sends them (bounded + validated by the route).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.brainstorm_boards (
  board_key   TEXT PRIMARY KEY,
  title       TEXT NOT NULL DEFAULT 'CEJ Studio Board',
  nodes       JSONB NOT NULL DEFAULT '[]'::JSONB,
  edges       JSONB NOT NULL DEFAULT '[]'::JSONB,
  activity    JSONB NOT NULL DEFAULT '[]'::JSONB,
  updated_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_brainstorm_boards_updated_at
  ON public.brainstorm_boards (updated_at DESC);

COMMENT ON TABLE public.brainstorm_boards IS
  'Persisted CEJ Studio brainstorm canvas boards (nodes/edges/activity JSONB).';

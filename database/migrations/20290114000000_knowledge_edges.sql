-- ============================================================================
-- CEJ Studio — typed knowledge-graph relationships.
--
-- Pairs with the existing memory-graph surface (20290112 brainstorm + the
-- confirmed_knowledge / campus_knowledge_docs / agent_abstentions /
-- agent_traces tables). Adds a durable, typed edge table so the Knowledge
-- Graph can show relationships with provenance instead of only keyword links.
--
-- Honesty contract (brief §1):
--   * `evidence_type` is the single source of truth for "how much is this
--     trusted": verified | source-derived | keyword | inferred.
--   * `confidence` is NULL unless a real scoring process produced a number.
--     No check constraint forces a value; a keyword/inferred edge stores NULL.
--   * `provenance` is a human-readable reference (table+row, or "derived: …").
--   * A UNIQUE key prevents duplicate identical relationships; ON DELETE
--     CASCADE on the entity refs is intentionally NOT used — source/target
--     are (kind, id) text pairs, not FKs, because the referenced rows live in
--     different tables and may be pruned independently. Dangling references
--     are surfaced to the UI, not silently dropped.
--
-- This migration is a reviewed proposal. It has NOT been applied to any
-- environment. Apply only through the normal migration pipeline.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.knowledge_edges (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_kind    TEXT NOT NULL CHECK (source_kind IN ('knowledge','document','gap','agent')),
  source_id      TEXT NOT NULL,
  target_kind    TEXT NOT NULL CHECK (target_kind IN ('knowledge','document','gap','agent')),
  target_id      TEXT NOT NULL,
  relationship   TEXT NOT NULL CHECK (relationship IN
                   ('DEPENDS_ON','USES','OWNED_BY','CREATED_BY','RELATED_TO','SUPERSEDES','CONFLICTS_WITH')),
  evidence_type  TEXT NOT NULL CHECK (evidence_type IN ('verified','source-derived','keyword','inferred')),
  provenance     TEXT,
  confidence     REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  created_by     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- One relationship between the same source/target pair.
  UNIQUE (source_kind, source_id, target_kind, target_id, relationship)
);

CREATE INDEX IF NOT EXISTS idx_knowledge_edges_source
  ON public.knowledge_edges (source_kind, source_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_edges_target
  ON public.knowledge_edges (target_kind, target_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_edges_relationship
  ON public.knowledge_edges (relationship, evidence_type);

COMMENT ON TABLE public.knowledge_edges IS
  'CEJ Studio typed knowledge-graph relationships with evidence provenance.';

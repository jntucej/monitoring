-- ============================================================================
-- CEJ Studio — unified cross-workspace event log (Workstream C).
--
-- `domain_outbox` already exists and already carries operational event types
-- (TOPOLOGY_MUTATED, KB_CONFIRMED, KNOWLEDGE_GAP_CARD, …). This table is the
-- Studio-scoped, *already-published* event stream the /api/sysadmin/studio-events
-- SSE route tails. It is NOT a second message broker: the relay writes one row
-- here per studio-relevant outbox event so the Studio can replay + live-stream
-- without coupling to outbox relay internals.
--
-- Idempotency: `event_id` is the server-assigned dedup key; `dedup_key` is a
-- content hash so a re-published event is not re-recorded.
--
-- Reviewed proposal. NOT applied to any environment.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.studio_events (
  event_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type    TEXT NOT NULL CHECK (event_type IN
                 ('agent.manifest.updated','mission.created','policy.verification.failed',
                  'knowledge.gap.recorded','brainstorm.board.updated','system.health.changed')),
  schema_version INTEGER NOT NULL DEFAULT 1,
  entity_id     TEXT,
  correlation_id TEXT,
  source        TEXT NOT NULL,           -- 'outbox:<type>' | 'sysadmin:<user>' | 'system'
  payload       JSONB NOT NULL DEFAULT '{}'::JSONB,
  provenance    TEXT,
  dedup_key     TEXT NOT NULL,
  occurred_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (dedup_key)
);

CREATE INDEX IF NOT EXISTS idx_studio_events_type_time
  ON public.studio_events (event_type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_studio_events_published
  ON public.studio_events (published_at);

COMMENT ON TABLE public.studio_events IS
  'CEJ Studio published cross-workspace event stream (SSE tail).';

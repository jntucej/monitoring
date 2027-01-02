-- ============================================================================
-- CEJ Studio — monotonic watermark column for studio_events.
--
-- The /api/sysadmin/studio-events SSE route tails `public.studio_events` with
-- an id watermark (WHERE id > $1 ORDER BY id) so a client can resume with
-- Last-Event-ID. The original migration (20290115000000_studio_events.sql)
-- keyed the table on `event_id UUID` and had NO monotonic integer column, so
-- the route's `MAX(id)` / `WHERE id > $1` poll referenced a column that does
-- not exist — every poll tick silently failed (caught + ignored) and the live
-- stream never delivered persisted rows.
--
-- Fix: add a monotonic `id` column backed by a sequence, backfill any existing
-- rows in occurred_at order so the watermark is monotonic with respect to
-- time, then enforce NOT NULL + index it for the poll. UUID `event_id` stays
-- the PK/dedup anchor.
--
-- Why not a bare `ADD COLUMN id BIGSERIAL`: a volatile default (nextval) is
-- NOT backfilled onto existing rows by ALTER TABLE — they would keep NULL id
-- and the watermark (MAX(id) / WHERE id >) would skip them. So we add a plain
-- BIGINT, backfill deterministically, attach the sequence, then set NOT NULL.
--
-- Reviewed proposal. NOT applied to any environment.
-- ============================================================================

-- 1. Add the column (plain BIGINT, nullable for now so the backfill can run).
ALTER TABLE public.studio_events
  ADD COLUMN IF NOT EXISTS id BIGINT;

-- 2. Backfill any rows that lack an id, in occurred_at order (stable tiebreak
--    on event_id so the assignment is deterministic across replays).
WITH ordered AS (
  SELECT event_id,
         ROW_NUMBER() OVER (ORDER BY occurred_at ASC, event_id ASC) AS rn
    FROM public.studio_events
   WHERE id IS NULL
)
UPDATE public.studio_events se
   SET id = o.rn
  FROM ordered o
 WHERE se.event_id = o.event_id;

-- 3. Create the backing sequence (idempotent) and aim it past the current max.
CREATE SEQUENCE IF NOT EXISTS public.studio_events_id_seq;
SELECT setval(
  'public.studio_events_id_seq',
  COALESCE((SELECT MAX(id) FROM public.studio_events), 0) + 1,
  false
);

-- 4. Wire the sequence as the column default and lock it down.
ALTER TABLE public.studio_events
  ALTER COLUMN id SET DEFAULT nextval('public.studio_events_id_seq');
ALTER TABLE public.studio_events
  ALTER COLUMN id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_studio_events_id
  ON public.studio_events (id);

COMMENT ON COLUMN public.studio_events.id IS
  'Monotonic watermark for the /api/sysadmin/studio-events SSE tail (Last-Event-ID resume).';

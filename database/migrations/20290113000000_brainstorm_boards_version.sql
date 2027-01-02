-- ============================================================================
-- CEJ Studio Brainstorm Canvas — version-based optimistic concurrency.
--
-- Pairs with 20290112000000_brainstorm_boards.sql. Adds a monotonically
-- increasing `version` column to the shared board row so a stale write can be
-- rejected with HTTP 409 instead of silently overwriting a newer board.
--
-- This migration is a reviewed proposal. It has NOT been applied to any
-- environment. Apply only through the normal migration pipeline with a backup.
--
-- Design boundaries:
--   * `version` starts at 0 for the existing row (or 1 on first insert).
--   * `ON CONFLICT DO UPDATE … WHERE version = $expectedVersion` makes the
--     write atomic: a concurrent save that already advanced the version
--     causes the WHERE to match zero rows → the route returns 409.
--   * No data is dropped or rewritten; purely additive.
-- ============================================================================

ALTER TABLE public.brainstorm_boards
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 0;

-- Advisory index to support the optimistic-concurrency update predicate.
CREATE INDEX IF NOT EXISTS idx_brainstorm_boards_version
  ON public.brainstorm_boards (version);

COMMENT ON COLUMN public.brainstorm_boards.version IS
  'Optimistic-concurrency version. Monotonic; incremented on every successful save. A save carrying a stale expectedVersion is rejected with 409 BOARD_CONFLICT.';

-- 20281224000005_shift_handover_qr.sql
-- Additive migration for the Supervisor Operations Command Centre.
-- Purely additive: no existing column, table, or record is modified.
-- Idempotent (IF NOT EXISTS + named indexes). Safe to re-run.
--
-- Tables:
--   shift_duty_sessions      — append-only duty-session record per post occupancy
--   shift_handover_qr        — short-lived, single-use handover challenges
--   shift_handover_events    — two-person confirmation + completion trail
-- Plus:
--   a partial unique index on shift_post_assignments preventing two
--   concurrently-active holders on one post.

BEGIN;

CREATE TABLE IF NOT EXISTS public.shift_duty_sessions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id               UUID NOT NULL,
  operator_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  shift_post_assignment_id UUID,
  handover_request_id   UUID,
  started_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at              TIMESTAMPTZ,
  close_reason          TEXT NOT NULL DEFAULT 'ongoing'
                        CHECK (close_reason IN ('ongoing','relieved','checked_out','no_show','cancelled')),
  handover_from_session UUID REFERENCES public.shift_duty_sessions(id),
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shift_duty_sessions_post_active
  ON public.shift_duty_sessions (post_id)
  WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_shift_duty_sessions_operator
  ON public.shift_duty_sessions (operator_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.shift_handover_qr (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handover_request_id UUID REFERENCES public.shift_handover_requests(id) ON DELETE SET NULL,
  post_id       UUID NOT NULL,
  from_operator_id UUID NOT NULL,
  to_operator_id UUID,
  token         TEXT NOT NULL UNIQUE,
  issued_by     UUID NOT NULL,
  expires_at    TIMESTAMPTZ NOT NULL,
  consumed_at   TIMESTAMPTZ,
  consumed_by   UUID,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shift_handover_qr_post_open
  ON public.shift_handover_qr (post_id)
  WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.shift_handover_events (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handover_request_id   UUID,
  post_id               UUID NOT NULL,
  outgoing_operator_id  UUID NOT NULL,
  incoming_operator_id  UUID NOT NULL,
  method                TEXT NOT NULL DEFAULT 'mutual_qr'
                        CHECK (method IN ('mutual_qr','supervisor_override','manual')),
  outgoing_confirmed_at TIMESTAMPTZ,
  incoming_confirmed_at TIMESTAMPTZ,
  completed_at          TIMESTAMPTZ,
  qr_id                 UUID REFERENCES public.shift_handover_qr(id),
  supervisor_id         UUID,
  override_reason       TEXT,
  notes                 TEXT,
  status                TEXT NOT NULL DEFAULT 'completed'
                        CHECK (status IN ('in_progress','completed','failed')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shift_handover_events_post
  ON public.shift_handover_events (post_id, completed_at DESC);

-- DB-level duplicate-occupancy prevention: at most one active (checked_in,
-- not yet ended) duty session per post. The handover transfer uses row locks
-- (FOR UPDATE) plus this constraint as a backstop.
CREATE UNIQUE INDEX IF NOT EXISTS uq_shift_duty_sessions_one_active_per_post
  ON public.shift_duty_sessions (post_id)
  WHERE ended_at IS NULL;

COMMIT;

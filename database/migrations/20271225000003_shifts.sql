-- 20271225000003_shifts.sql
-- Adds the duty/shift roster tables: `shifts` (recurring duty pattern per
-- person+gate) and `shift_instances` (dated, materialized occurrences).
-- Idempotent (IF NOT EXISTS + named indexes). Safe to re-run.
--
-- Powers the "Shift / Duty roster" section of the person profile
-- (GET /api/admin/people/:id -> shifts + next_instances).

CREATE TABLE IF NOT EXISTS public.shifts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gate_id      UUID REFERENCES gates(id) ON DELETE SET NULL,
  role_label   TEXT,
  weekday      INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0=Sun..6=Sat
  start_time   TIME NOT NULL DEFAULT '08:00',
  end_time     TIME NOT NULL DEFAULT '16:00',
  notes        TEXT,
  enabled      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shifts_user ON public.shifts(user_id);
CREATE INDEX IF NOT EXISTS idx_shifts_gate ON public.shifts(gate_id);
CREATE INDEX IF NOT EXISTS idx_shifts_active ON public.shifts (user_id, gate_id, weekday) WHERE enabled;

CREATE TABLE IF NOT EXISTS public.shift_instances (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id     UUID REFERENCES shifts(id) ON DELETE SET NULL,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  gate_id      UUID REFERENCES gates(id) ON DELETE SET NULL,
  shift_date   DATE NOT NULL,
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL,
  status       TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','in_progress','completed','missed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shift_instances_user_date ON public.shift_instances(user_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_shift_instances_gate_date ON public.shift_instances(gate_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_shift_instances_window ON public.shift_instances (starts_at, ends_at);
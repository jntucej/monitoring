-- 20270206000001_class_schedule_and_attendance.sql
--
-- Adds two new tables to support "which classes are running / scheduled / idle
-- right now" and per-class attendance rollup for the principal operations view.
--
--   class_schedule   — per-day, per-class time window (weekday 0-6, start/end
--                       time, room, teacher). This is the "timetable" layer
--                       that drives SCHEDULED/RUNNING/IDLE state in the BFF.
--   attendance_daily— per-class, per-day rollup: enrolled, present, absent.
--                       Computed from attendance_records + class enrolment.
--
-- Idempotent: every DDL is IF NOT EXISTS.

BEGIN;

-- ── class_schedule (weekly timetable entry per class) ───────────────────────
CREATE TABLE IF NOT EXISTS public.class_schedule (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id        UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  weekday         INT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  start_time      TIME NOT NULL,
  end_time        TIME NOT NULL,
  room            TEXT,
  teacher_id      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  subject_code    TEXT,
  status          TEXT NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active','cancelled','suspended')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, weekday, start_time)
);
CREATE INDEX IF NOT EXISTS idx_class_schedule_weekday
  ON public.class_schedule (weekday, start_time);
CREATE INDEX IF NOT EXISTS idx_class_schedule_class
  ON public.class_schedule (class_id);

-- ── attendance_daily (per-class, per-day rollup) ────────────────────────────
CREATE TABLE IF NOT EXISTS public.attendance_daily (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id        UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  date            DATE NOT NULL,
  enrolled        INT NOT NULL DEFAULT 0,
  present         INT NOT NULL DEFAULT 0,
  absent          INT NOT NULL DEFAULT 0,
  late            INT NOT NULL DEFAULT 0,
  excused         INT NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, date)
);
CREATE INDEX IF NOT EXISTS idx_attendance_daily_class_date
  ON public.attendance_daily (class_id, date DESC);

COMMIT;

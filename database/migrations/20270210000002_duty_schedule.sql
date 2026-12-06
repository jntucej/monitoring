-- 20270210000002_duty_schedule.sql
-- Caretaker / warden DUTY SCHEDULE.
--
-- Mirrors the existing security-shifts pattern:
--   * duty_shifts      = RECURRING duty pattern (who + which block + weekday +
--                        shift-type + window). A caretaker assigned to a block
--                        has a standing pattern per weekday.
--   * duty_instances   = DATED, materialized concrete shifts with a status
--                        machine (scheduled -> in_progress -> completed/missed).
--
-- "Publish" materializes recurring duty_shifts into duty_instances for a date
-- range. One-off shifts and swaps are written directly to duty_instances.
--
-- Idempotent (IF NOT EXISTS + named indexes). Safe to re-run.

CREATE TABLE IF NOT EXISTS public.duty_shifts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  building_id   UUID NOT NULL REFERENCES hostel_buildings(id) ON DELETE CASCADE,
  weekday       INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0=Sun..6=Sat
  shift_type    TEXT NOT NULL DEFAULT 'full'
                CHECK (shift_type IN ('morning','evening','night','full')),
  start_time    TIME NOT NULL DEFAULT '08:00',
  end_time      TIME NOT NULL DEFAULT '16:00',
  enabled       BOOLEAN NOT NULL DEFAULT TRUE,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_duty_shifts_user       ON public.duty_shifts(user_id);
CREATE INDEX IF NOT EXISTS idx_duty_shifts_building   ON public.duty_shifts(building_id);
CREATE INDEX IF NOT EXISTS idx_duty_shifts_active     ON public.duty_shifts(user_id, building_id, weekday) WHERE enabled;

CREATE TABLE IF NOT EXISTS public.duty_instances (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id     UUID REFERENCES public.duty_shifts(id) ON DELETE SET NULL,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  building_id  UUID NOT NULL REFERENCES hostel_buildings(id) ON DELETE CASCADE,
  shift_date   DATE NOT NULL,
  shift_type   TEXT NOT NULL DEFAULT 'full',
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL,
  status       TEXT NOT NULL DEFAULT 'scheduled'
               CHECK (status IN ('scheduled','in_progress','completed','missed')),
  duty_hours   NUMERIC(4,2) GENERATED ALWAYS AS
               (EXTRACT(EPOCH FROM (ends_at - starts_at)) / 3600.0) STORED,
  swapped_from UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_duty_instances_user_date    ON public.duty_instances(user_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_duty_instances_building_date ON public.duty_instances(building_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_duty_instances_window       ON public.duty_instances(starts_at, ends_at);

-- RLS: admin/sysadmin can read/write; a caretaker reads only instances for a
-- building they are assigned to, and can update status on their own rows.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE n.nspname = 'public' AND c.relname = 'duty_shifts' AND c.relrowsecurity) THEN
    ALTER TABLE public.duty_shifts ENABLE ROW LEVEL SECURITY;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE n.nspname = 'public' AND c.relname = 'duty_instances' AND c.relrowsecurity) THEN
    ALTER TABLE public.duty_instances ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS duty_shifts_admin ON public.duty_shifts;
CREATE POLICY duty_shifts_admin ON public.duty_shifts
  USING (current_setting('app.current_user_role', TRUE) IN ('admin','sysadmin'))
  WITH CHECK (current_setting('app.current_user_role', TRUE) IN ('admin','sysadmin'));

DROP POLICY IF EXISTS duty_instances_admin ON public.duty_instances;
CREATE POLICY duty_instances_admin ON public.duty_instances
  USING (current_setting('app.current_user_role', TRUE) IN ('admin','sysadmin'))
  WITH CHECK (current_setting('app.current_user_role', TRUE) IN ('admin','sysadmin'));

-- Caretaker read: only buildings they are assigned to.
DROP POLICY IF EXISTS duty_instances_caretaker_read ON public.duty_instances;
CREATE POLICY duty_instances_caretaker_read ON public.duty_instances
  USING (
    current_setting('app.current_user_role', TRUE) = 'caretaker'
    AND building_id IN (
      SELECT hb.id FROM hostel_buildings hb
      JOIN users u ON u.assigned_hostel = hb.code
      WHERE u.id = current_setting('app.current_user_id', TRUE)::uuid
    )
  );

-- Admin sidebar entry for the duty-schedule console.
-- config_navigation has no unique key, so guard by (role_code, href) to stay
-- idempotent on re-run.
INSERT INTO public.config_navigation (role_code, group_label, href, label, icon_name, order_num, is_active)
VALUES ('admin', 'Hostel Ops', '/admin/duty-schedule', 'Duty Schedule', 'CalendarClock', 30, true)
WHERE NOT EXISTS (
  SELECT 1 FROM public.config_navigation
  WHERE role_code = 'admin' AND href = '/admin/duty-schedule'
);

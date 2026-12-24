-- Migration: 20281224000007_staff_tasks_table.sql
-- Purpose: Add public.staff_tasks table for the Staff Operations Management
--          System (My Tasks module). Separate from public.work_orders which
--          is for estate maintenance tickets.
--
-- Each row represents one task assigned to a staff member. Columns mirror the
-- logical Task type in src/lib/staff-operations/types.ts so the API layer can
-- read/write without object-relational impedance mismatch.
--
BEGIN;

-- ── staff_tasks table ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.staff_tasks (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id             TEXT NOT NULL UNIQUE,        -- human ref e.g. TSK-2024-001
  title               TEXT NOT NULL,
  description         TEXT,
  priority            TEXT NOT NULL DEFAULT 'medium'
                      CHECK (priority IN ('low','medium','high','urgent')),
  status              TEXT NOT NULL DEFAULT 'assigned'
                      CHECK (status IN (
                        'assigned','acknowledged','in_progress',
                        'submitted_for_review','approved','rejected',
                        'completed','blocked','on_hold','cancelled','overdue'
                      )),
  assigned_to         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_by         UUID REFERENCES public.users(id) ON DELETE SET NULL,
  workplace_id        UUID,
  workplace_name      TEXT,
  shift_id            UUID,
  deadline            TIMESTAMPTZ,
  estimated_duration_minutes INTEGER,
  actual_started_at   TIMESTAMPTZ,
  actual_completed_at TIMESTAMPTZ,
  required_evidence   BOOLEAN NOT NULL DEFAULT FALSE,
  verification_required BOOLEAN NOT NULL DEFAULT FALSE,
  completion_description TEXT,
  evidence_urls       TEXT[] NOT NULL DEFAULT '{}',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_tasks_assigned_to
  ON public.staff_tasks (assigned_to);
CREATE INDEX IF NOT EXISTS idx_staff_tasks_status
  ON public.staff_tasks (status);
CREATE INDEX IF NOT EXISTS idx_staff_tasks_deadline
  ON public.staff_tasks (deadline);
CREATE INDEX IF NOT EXISTS idx_staff_tasks_workplace
  ON public.staff_tasks (workplace_id);

-- ── task_checklist_items ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.task_checklist_items (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     UUID NOT NULL REFERENCES public.staff_tasks(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  required    BOOLEAN NOT NULL DEFAULT TRUE,
  checked     BOOLEAN NOT NULL DEFAULT FALSE,
  checked_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_task_checklist_items_task
  ON public.task_checklist_items (task_id);

-- ── task_activity_log ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.task_activity_log (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id    UUID NOT NULL REFERENCES public.staff_tasks(id) ON DELETE CASCADE,
  action     TEXT NOT NULL,
  actor_id   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role TEXT,
  timestamp  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason     TEXT,
  metadata   JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_task_activity_log_task
  ON public.task_activity_log (task_id);
CREATE INDEX IF NOT EXISTS idx_task_activity_log_timestamp
  ON public.task_activity_log (timestamp DESC);

-- ── RLS: staff can read/write own tasks; admin/sysadmin read/write all ────
ALTER TABLE public.staff_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_activity_log ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='staff_tasks'
      AND policyname='staff_tasks_own'
  ) THEN
    CREATE POLICY staff_tasks_own ON public.staff_tasks
      FOR ALL TO authenticated
      USING (assigned_to = current_setting('app.current_user_id', true)::uuid
             OR assigned_by = current_setting('app.current_user_id', true)::uuid
             OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'))
      WITH CHECK (assigned_to = current_setting('app.current_user_id', true)::uuid
                  OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_checklist_items'
      AND policyname='task_checklist_items_own'
  ) THEN
    CREATE POLICY task_checklist_items_own ON public.task_checklist_items
      FOR ALL TO authenticated
      USING (
        EXISTS (SELECT 1 FROM public.staff_tasks st WHERE st.id = task_checklist_items.task_id
          AND (st.assigned_to = current_setting('app.current_user_id', true)::uuid
               OR st.assigned_by = current_setting('app.current_user_id', true)::uuid
               OR current_setting('app.current_user_role', true) IN ('admin','sysadmin')))
      )
      WITH CHECK (
        EXISTS (SELECT 1 FROM public.staff_tasks st WHERE st.id = task_checklist_items.task_id
          AND (st.assigned_to = current_setting('app.current_user_id', true)::uuid
               OR st.assigned_by = current_setting('app.current_user_id', true)::uuid
               OR current_setting('app.current_user_role', true) IN ('admin','sysadmin')))
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='task_activity_log'
      AND policyname='task_activity_log_own'
  ) THEN
    CREATE POLICY task_activity_log_own ON public.task_activity_log
      FOR ALL TO authenticated
      USING (
        EXISTS (SELECT 1 FROM public.staff_tasks st WHERE st.id = task_activity_log.task_id
          AND (st.assigned_to = current_setting('app.current_user_id', true)::uuid
               OR st.assigned_by = current_setting('app.current_user_id', true)::uuid
               OR current_setting('app.current_user_role', true) IN ('admin','sysadmin')))
      )
      WITH CHECK (
        EXISTS (SELECT 1 FROM public.staff_tasks st WHERE st.id = task_activity_log.task_id
          AND (st.assigned_to = current_setting('app.current_user_id', true)::uuid
               OR st.assigned_by = current_setting('app.current_user_id', true)::uuid
               OR current_setting('app.current_user_role', true) IN ('admin','sysadmin')))
      );
  END IF;
END $$;

-- ── register migration ───────────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20281224000007',
  '20281224000007_staff_tasks_table.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

COMMIT;

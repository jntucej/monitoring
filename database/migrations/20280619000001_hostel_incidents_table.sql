-- 20280619000001_hostel_incidents_table.sql
-- The discipline-incident log (STEP 3.7) was written against public.hostel_incidents
-- by /api/hostel-manager/incidents, /api/hostel/hardware/reconcile and the
-- principal/hostel harnesses, but no migration ever created the table — so
-- every insert/select on it failed at runtime. This migration adds it with
-- the union of columns all callers use:
--   * id, student_id, hostel_block, category, description, status,
--     logged_by, logged_at, escalated_by, escalated_at
--     (hostel-manager/incidents GET/POST/escalate)
--   * incident_type, severity, created_at (principal harness estate breach)
BEGIN;

CREATE TABLE IF NOT EXISTS public.hostel_incidents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id    uuid REFERENCES public.users(id) ON DELETE SET NULL,
  hostel_block  text,
  incident_type text,
  category      text NOT NULL DEFAULT 'MISCONDUCT',
  description   text NOT NULL,
  status        text NOT NULL DEFAULT 'OPEN'
                CHECK (status IN ('OPEN', 'INVESTIGATING', 'RESOLVED', 'ESCALATED')),
  severity      text CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  logged_by     uuid REFERENCES public.users(id) ON DELETE SET NULL,
  logged_at     timestamptz NOT NULL DEFAULT now(),
  escalated_by  uuid REFERENCES public.users(id) ON DELETE SET NULL,
  escalated_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hostel_incidents_log_order
  ON public.hostel_incidents (logged_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_hostel_incidents_status
  ON public.hostel_incidents (status);
CREATE INDEX IF NOT EXISTS idx_hostel_incidents_student
  ON public.hostel_incidents (student_id);

COMMIT;

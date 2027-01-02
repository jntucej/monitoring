-- Migration: 20281224000009_staff_requests_table.sql
-- Purpose: Add public.staff_requests table for the Requests & Communication
--          module (P4/P5 of staff ops). Supports exit-pass, leave,
--          attendance-correction, workplace-change, and other request types
--          with multi-stage approval lifecycle.
BEGIN;

-- ── staff_requests table ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.staff_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number        TEXT UNIQUE,
  request_type         TEXT NOT NULL
                      CHECK (request_type IN (
                        'exit_pass','leave','attendance_correction',
                        'workplace_change','duty_clarification',
                        'document_submission','permission','assistance'
                      )),
  staff_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reason               TEXT NOT NULL,
  expected_departure   TIMESTAMPTZ,
  expected_return      TIMESTAMPTZ,
  destination          TEXT,
  supporting_document_url TEXT,
  additional_remarks   TEXT,
  reporting_supervisor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approver_id          UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status               TEXT NOT NULL DEFAULT 'pending_approval'
                      CHECK (status IN (
                        'pending_approval','approved','rejected','active',
                        'returned','expired','overdue','cancelled',
                        'more_info_required'
                      )),
  current_stage        TEXT,
  qr_code_url          TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_requests_staff
  ON public.staff_requests (staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_requests_status
  ON public.staff_requests (status);
CREATE INDEX IF NOT EXISTS idx_staff_requests_ticket
  ON public.staff_requests (ticket_number);

-- ── request_stage_history table (full audit trail per stage transition) ──
CREATE TABLE IF NOT EXISTS public.request_stage_history (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id  UUID NOT NULL REFERENCES public.staff_requests(id) ON DELETE CASCADE,
  stage       TEXT NOT NULL,
  actor_id    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_role  TEXT,
  action      TEXT NOT NULL,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason      TEXT
);

CREATE INDEX IF NOT EXISTS idx_request_stage_history_request
  ON public.request_stage_history (request_id);

-- ── RLS: staff read/write own requests; approvers read assigned requests ──
ALTER TABLE public.staff_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.request_stage_history ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='staff_requests'
      AND policyname='staff_requests_own'
  ) THEN
    CREATE POLICY staff_requests_own ON public.staff_requests
      FOR ALL TO authenticated
      USING (staff_id = current_setting('app.current_user_id', true)::uuid
             OR reporting_supervisor_id = current_setting('app.current_user_id', true)::uuid
             OR approver_id = current_setting('app.current_user_id', true)::uuid
             OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'))
      WITH CHECK (staff_id = current_setting('app.current_user_id', true)::uuid
                  OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='request_stage_history'
      AND policyname='request_stage_history_read'
  ) THEN
    CREATE POLICY request_stage_history_read ON public.request_stage_history
      FOR SELECT TO authenticated
      USING (
        EXISTS (SELECT 1 FROM public.staff_requests sr WHERE sr.id = request_stage_history.request_id
          AND (sr.staff_id = current_setting('app.current_user_id', true)::uuid
               OR sr.reporting_supervisor_id = current_setting('app.current_user_id', true)::uuid
               OR sr.approver_id = current_setting('app.current_user_id', true)::uuid
               OR current_setting('app.current_user_role', true) IN ('admin','sysadmin')))
      );
  END IF;
END $$;

-- ── register migration ──────────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20281224000009',
  '20281224000009_staff_requests_table.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

COMMIT;

-- ============================================================================
-- Migration: 20281230000006_staff_attendance_corrections
-- Purpose: audit finding ATT-03 — the staff missed-scan correction route
--          (src/app/api/staff/attendance/missed-scan) stored its requests
--          in `attendance_disputes`, whose DDL is the STUDENT dispute table
--          (person_id + 4-value status CHECK + UNIQUE(person_id,date,status)).
--          The route's dedupe SELECT and INSERT both reference columns that
--          table does not have (staff_id, event_type, claimed_time,
--          workplace, supporting_document_url, additional_explanation,
--          requested_by) → the flow statically can never execute.
--
--          This creates the dedicated table the route's own contract
--          describes (statuses are the route's own lowercase set:
--          submitted / approved / rejected / cancelled).
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.staff_attendance_corrections (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id                  UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date                      DATE NOT NULL,
  event_type                TEXT NOT NULL,           -- campus_entry | campus_exit | workplace_transfer | shift_start | shift_end
  claimed_time              TIMESTAMPTZ NOT NULL,
  workplace                 TEXT,
  reason                    TEXT NOT NULL,
  supporting_document_url   TEXT,
  additional_explanation    TEXT,
  status                    TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','approved','rejected','cancelled')),
  reviewed_by               UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at               TIMESTAMPTZ,
  requested_by              UUID REFERENCES public.users(id) ON DELETE SET NULL,
  requested_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- The route's dedupe guard: one open request per
-- (staff, date, event_type, claimed_time).
CREATE UNIQUE INDEX IF NOT EXISTS staff_attendance_corrections_open_uq
  ON public.staff_attendance_corrections (staff_id, date, event_type, claimed_time)
  WHERE status = 'submitted';

COMMIT;

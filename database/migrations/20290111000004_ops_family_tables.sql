-- ============================================================================
-- Migration: 20270204000062_ops_family_tables
-- Purpose: The /ops (CareTaker/Supervisor/Worker/Mess) + /family (Visitor)
--   role specs require three state machines that have NO live equivalent.
--   Everything else reuses existing tables (support_tickets, gate_passes,
--   mess_meal_served, visitor_logs). This adds ONLY the missing DDL:
--
--   1. work_orders            — unified CARETAKER->SUPERVISOR->WORKER lifecycle
--                               (the spec's Tab-1 ledger; supersedes ad-hoc
--                               support_tickets status for estate work).
--   2. visitor_passes         — ephemeral digital guest-pass QR state machine
--                               PENDING_HOST->APPROVED->CHECKED_IN->CHECKED_OUT/EXPIRED.
--   3. daily_mess_rates       — MESS_INCHARGE locked daily per-plate rate ledger
--                               (DAILY_MESS_RATE_LOCKED -> HOSTEL_MANAGER billing).
--
-- All single-tenant (JNTUH CEJ). Idempotent: IF NOT EXISTS + guarded constraints.
-- ============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '60s';

BEGIN;

-- ── 1. work_orders (unified estate maintenance lifecycle) ──────────────────
CREATE TABLE IF NOT EXISTS public.work_orders (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_role         TEXT NOT NULL,            -- caretaker | mess_incharge | hostel_manager | staff
  block_code          TEXT,                      -- BOYS_HOSTEL / GIRLS_HOSTEL / MESS unit
  room_code           TEXT,
  trade               TEXT NOT NULL,            -- electrical | power_backup | water_ro | plumbing | housekeeping | civil_furniture
  priority            TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','critical')),
  subject             TEXT NOT NULL,
  detail              TEXT,
  status              TEXT NOT NULL DEFAULT 'OPEN'
                      CHECK (status IN ('OPEN','ASSIGNED','IN_PROGRESS','PENDING_VERIFICATION','CLOSED','REOPENED')),
  assigned_worker_id  UUID,                     -- the WORKER user
  supervisor_id       UUID,                     -- the SUPERVISOR dispatcher
  sla_watch_id        UUID,                     -- references deadline_watches (SLA watch)
  completion_note     TEXT,                     -- worker rework / parts notes
  photo_proof_url     TEXT,                     -- worker-uploaded proof
  verified_by         UUID,                     -- supervisor / caretaker who closed
  verified_at         TIMESTAMPTZ,
  source_ticket_ref   TEXT,                     -- link back to support_tickets if raised there
  opened_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at           TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS work_orders_status_idx  ON public.work_orders (status);
CREATE INDEX IF NOT EXISTS work_orders_worker_idx  ON public.work_orders (assigned_worker_id);
CREATE INDEX IF NOT EXISTS work_orders_block_idx   ON public.work_orders (block_code, status);

-- ── 2. visitor_passes (ephemeral digital guest-pass QR) ───────────────────
CREATE TABLE IF NOT EXISTS public.visitor_passes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_token            TEXT NOT NULL,            -- deterministic, offline-cacheable
  visitor_name        TEXT NOT NULL,
  visitor_phone       TEXT NOT NULL,
  id_document_type    TEXT,
  id_last4            TEXT,
  host_user_id        UUID,
  host_name           TEXT,
  host_department     TEXT,
  destination_block   TEXT,
  purpose             TEXT NOT NULL,            -- admissions | official_meeting | vendor_delivery | guest_lecture | parent_visit
  status              TEXT NOT NULL DEFAULT 'PENDING_HOST'
                      CHECK (status IN ('PENDING_HOST','APPROVED','CHECKED_IN','CHECKED_OUT','EXPIRED')),
  valid_until         TIMESTAMPTZ NOT NULL,
  gate_in_at          TIMESTAMPTZ,
  gate_out_at         TIMESTAMPTZ,
  operator_gate_id    TEXT,                     -- gate_code (gate.name, never raw uuid)
  sla_watch_id        UUID,                     -- references deadline_watches (overstay watch)
  hostel_permission_code TEXT,                  -- required if destination is a residential hostel
  requested_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS visitor_passes_qr_idx     ON public.visitor_passes (qr_token);
CREATE INDEX IF NOT EXISTS visitor_passes_status_idx ON public.visitor_passes (status, valid_until);
CREATE INDEX IF NOT EXISTS visitor_passes_phone_idx  ON public.visitor_passes (visitor_phone);

-- ── 3. daily_mess_rates (locked per-plate rate ledger) ──────────────────────
CREATE TABLE IF NOT EXISTS public.daily_mess_rates (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mess_unit           TEXT NOT NULL,             -- BOYS_MESS | GIRLS_MESS (from catalog)
  rate_date           DATE NOT NULL,
  active_residents    INT NOT NULL DEFAULT 0,
  approved_rebates    INT NOT NULL DEFAULT 0,
  net_plates          INT NOT NULL DEFAULT 0,
  procurement_inr     NUMERIC(10,2) NOT NULL DEFAULT 0,
  computed_rate_inr   NUMERIC(10,2) NOT NULL,
  within_catalog_band BOOLEAN,                   -- amber flag when outside catalog.facilities_config.daily_mess_rate_band
  idempotency_key     TEXT UNIQUE,               -- {{mess_unit}}:{{date}}:DAILY_RATE
  processed_event     BOOLEAN NOT NULL DEFAULT false,
  locked_by           TEXT,                      -- mess_incharge user handle
  synced_to_hostel_manager BOOLEAN NOT NULL DEFAULT false,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS daily_mess_rates_unit_date
  ON public.daily_mess_rates (mess_unit, rate_date);

COMMIT;

-- ── Verify ──────────────────────────────────────────────────────────────────
SELECT 'work_orders ' || (count(*) > 0) AS wo_ok FROM information_schema.tables WHERE table_name='work_orders';
SELECT 'visitor_passes ' || (count(*) > 0) AS vp_ok FROM information_schema.tables WHERE table_name='visitor_passes';
SELECT 'daily_mess_rates ' || (count(*) > 0) AS dmr_ok FROM information_schema.tables WHERE table_name='daily_mess_rates';

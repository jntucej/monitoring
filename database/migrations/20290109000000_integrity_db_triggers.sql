-- ============================================================================
-- Integrity DB triggers (audit 2026-12-29, Phase 2 Step 1):
-- zero blind spots on direct-DB injection.
--
-- Thin enqueue only — NO business logic in the trigger:
--   users / student_details / faculty_assignments / class_rosters mutations
--   enqueue one INTEGRITY_CHECK_REQUIRED row into domain_outbox, deduped by
--   a deterministic per-mutation idempotency key (retries/double-fires
--   coalesce; ON CONFLICT on the UNIQUE idempotency_key index).
--
-- A dedicated consumer (worker/jobs/integrity_check_consumer.js, 30s) claims
-- these rows and runs the scoped integrity reconcile on the web side
-- (detectors → upsert integrity_issues → owner routing → notification), so
-- a bare `psql` INSERT surfaces as a persistent, evidence-backed, role-routed
-- issue — the acceptance condition.
--
-- UPDATE triggers are WHEN-scoped to relationship-meaningful columns so
-- harmless touches (updated_at, session_version, last_seen) never enqueue.
-- ============================================================================

-- Provenance column so the UI can badge DB_TRIGGER-detected issues.
ALTER TABLE public.integrity_issues
  ADD COLUMN IF NOT EXISTS detected_source text NOT NULL DEFAULT 'RECONCILER';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'ck_integrity_issues_detected_source'
  ) THEN
    ALTER TABLE public.integrity_issues
      ADD CONSTRAINT ck_integrity_issues_detected_source
      CHECK (detected_source IN ('API', 'IMPORT', 'DB_TRIGGER', 'RECONCILER'));
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.fn_enqueue_integrity_check()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_row      jsonb;
  v_entity_id uuid;
  v_payload  jsonb;
  v_dedupe   text;
BEGIN
  -- NEW is typed per table, so it must be read via jsonb — a direct
  -- NEW.<col> CASE would fail on tables missing that column.
  v_row := to_jsonb(NEW);

  -- Which person/record does this mutation touch?
  v_entity_id := CASE TG_TABLE_NAME
    WHEN 'users'               THEN (v_row->>'id')::uuid
    WHEN 'student_details'     THEN (v_row->>'user_id')::uuid
    WHEN 'faculty_assignments' THEN (v_row->>'faculty_id')::uuid
    WHEN 'class_rosters'       THEN (v_row->>'student_id')::uuid
  END;

  v_payload := jsonb_build_object(
    'table',    TG_TABLE_NAME,
    'op',       TG_OP,
    'entityId', v_entity_id
  );

  -- Deterministic per-mutation key (same-second double-fires coalesce).
  v_dedupe := format(
    'integrity:%s:%s:%s:%s',
    TG_TABLE_NAME,
    TG_OP,
    COALESCE(v_entity_id::text, 'null'),
    extract(epoch FROM clock_timestamp())::bigint
  );

  INSERT INTO public.domain_outbox (event_type, idempotency_key, payload, status)
  VALUES ('INTEGRITY_CHECK_REQUIRED', v_dedupe, v_payload, 'PENDING')
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN NEW;
END;
$$;

-- ── users: identity / role / department / soft-delete mutations ─────────────
DROP TRIGGER IF EXISTS trg_users_integrity_enqueue ON public.users;
CREATE TRIGGER trg_users_integrity_enqueue
AFTER INSERT ON public.users
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_users_integrity_enqueue_upd ON public.users;
CREATE TRIGGER trg_users_integrity_enqueue_upd
AFTER UPDATE ON public.users
FOR EACH ROW
WHEN (
   OLD.role IS DISTINCT FROM NEW.role
OR OLD.status IS DISTINCT FROM NEW.status
OR OLD.department_id IS DISTINCT FROM NEW.department_id
OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── student_details: enrollment / department / lifecycle mutations ─────────
DROP TRIGGER IF EXISTS trg_student_details_integrity_enqueue ON public.student_details;
CREATE TRIGGER trg_student_details_integrity_enqueue
AFTER INSERT ON public.student_details
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_student_details_integrity_enqueue_upd ON public.student_details;
CREATE TRIGGER trg_student_details_integrity_enqueue_upd
AFTER UPDATE ON public.student_details
FOR EACH ROW
WHEN (
   OLD.class_id IS DISTINCT FROM NEW.class_id
OR OLD.department IS DISTINCT FROM NEW.department
OR OLD.lifecycle_status IS DISTINCT FROM NEW.lifecycle_status
OR OLD.hostel_block IS DISTINCT FROM NEW.hostel_block
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── faculty_assignments: assignment / scope mutations ───────────────────────
DROP TRIGGER IF EXISTS trg_faculty_assignments_integrity_enqueue ON public.faculty_assignments;
CREATE TRIGGER trg_faculty_assignments_integrity_enqueue
AFTER INSERT ON public.faculty_assignments
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_faculty_assignments_integrity_enqueue_upd ON public.faculty_assignments;
CREATE TRIGGER trg_faculty_assignments_integrity_enqueue_upd
AFTER UPDATE ON public.faculty_assignments
FOR EACH ROW
WHEN (
   OLD.faculty_id IS DISTINCT FROM NEW.faculty_id
OR OLD.class_id IS DISTINCT FROM NEW.class_id
OR OLD.subject_code IS DISTINCT FROM NEW.subject_code
OR OLD.is_active IS DISTINCT FROM NEW.is_active
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── class_rosters: roster link mutations ────────────────────────────────────
DROP TRIGGER IF EXISTS trg_class_rosters_integrity_enqueue ON public.class_rosters;
CREATE TRIGGER trg_class_rosters_integrity_enqueue
AFTER INSERT ON public.class_rosters
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_class_rosters_integrity_enqueue_upd ON public.class_rosters;
CREATE TRIGGER trg_class_rosters_integrity_enqueue_upd
AFTER UPDATE ON public.class_rosters
FOR EACH ROW
WHEN (
   OLD.student_id IS DISTINCT FROM NEW.student_id
OR OLD.section_id IS DISTINCT FROM NEW.section_id
OR OLD.removed_at IS DISTINCT FROM NEW.removed_at
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

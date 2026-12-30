-- ============================================================================
-- Integrity DB triggers v2 (audit 2026-12-29, Phase B sequence step 3):
-- thin change-capture for the relationship-bearing tables that were
-- reconciliation-only after the Tables capability exposed the gaps.
--
-- Design rules (per spec — NOT a blanket trigger sweep):
--   * Triggers enqueue ONLY. No business logic, no detector runs.
--   * One deterministic idempotency key per mutation (same-second
--     double-fires coalesce via the UNIQUE idempotency_key index).
--   * UPDATE triggers are WHEN-scoped to relationship-meaningful columns so
--     audit/updated_at/session churn never enqueues.
--   * Payload carries `focus`: true when the mutated record's own id is a
--     reconcile entity (the scoped consumer path), false when the blast
--     radius is wider than the row (the consumer falls back to a full
--     scoped-by-nothing reconcile — still idempotent + transition-notify).
--
-- Entity semantics (verified against live detectors, 2026-12-29):
--   users/students/faculty/class_rosters  → person-centric (v1, unchanged)
--   subject_faculty_wirings               → faculty_profiles.user_id (I-11/I-12)
--   timetable_slots                        → slot id (I-14 slotId)
--   attendance_records                     → record id (I-15 recordId)
--   hostel_room_allotments                 → allotment id (I-09 allotment)
--   classes / subjects / class_periods     → FOCUS=FALSE: their issues are
--       keyed by students/assignments/attendance-records, not by the
--       config row itself — a config mutation re-sweeps the domain.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_enqueue_integrity_check()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_row      jsonb;
  v_entity   text;
  v_focus    boolean;
  v_payload  jsonb;
  v_dedupe   text;
BEGIN
  -- NEW is typed per table, so read it via jsonb (a direct NEW.<col> CASE
  -- would fail on tables missing that column).
  v_row := to_jsonb(NEW);

  -- Per-table entity + focus resolution (verified detector-entity mapping).
  v_entity := CASE TG_TABLE_NAME
    WHEN 'users'                THEN (v_row->>'id')
    WHEN 'student_details'      THEN (v_row->>'user_id')
    WHEN 'faculty_assignments'  THEN (v_row->>'faculty_id')
    WHEN 'class_rosters'        THEN (v_row->>'student_id')
    WHEN 'subject_faculty_wirings' THEN (
         SELECT p.user_id::text FROM public.faculty_profiles p
          WHERE p.id = (v_row->>'faculty_id')::uuid LIMIT 1
     )
    WHEN 'timetable_slots'      THEN (v_row->>'id')
    WHEN 'attendance_records'   THEN (v_row->>'id')
    WHEN 'hostel_room_allotments' THEN (v_row->>'id')
    ELSE NULL
  END;

  v_focus := CASE TG_TABLE_NAME
    WHEN 'users'                THEN TRUE
    WHEN 'student_details'      THEN TRUE
    WHEN 'faculty_assignments'  THEN TRUE
    WHEN 'class_rosters'        THEN TRUE
    WHEN 'subject_faculty_wirings' THEN (v_entity IS NOT NULL)
    WHEN 'timetable_slots'      THEN TRUE
    WHEN 'attendance_records'   THEN TRUE
    WHEN 'hostel_room_allotments' THEN TRUE
    -- config tables: issues are keyed by the dependent records, not this row
    WHEN 'classes'             THEN FALSE
    WHEN 'subjects'            THEN FALSE
    WHEN 'class_periods'       THEN FALSE
    ELSE FALSE
  END;

  IF TG_TABLE_NAME = 'subjects' THEN
    -- subjects PK is a text code, not a uuid.
    v_entity := v_row->>'code';
  END IF;

  v_payload := jsonb_build_object(
    'table',  TG_TABLE_NAME,
    'op',     TG_OP,
    'entityId', v_entity,
    'focus',  v_focus
  );

  -- Deterministic per-mutation key (same-second double-fires coalesce).
  v_dedupe := format(
    'integrity:%s:%s:%s:%s',
    TG_TABLE_NAME,
    TG_OP,
    COALESCE(v_entity, 'null'),
    extract(epoch FROM clock_timestamp())::bigint
  );

  INSERT INTO public.domain_outbox (event_type, idempotency_key, payload, status)
  VALUES ('INTEGRITY_CHECK_REQUIRED', v_dedupe, v_payload, 'PENDING')
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN NEW;
END;
$$;

-- ── classes: enrollment/config mutations re-sweep student enrollment ──────
DROP TRIGGER IF EXISTS trg_classes_integrity_enqueue ON public.classes;
CREATE TRIGGER trg_classes_integrity_enqueue
AFTER INSERT ON public.classes
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_classes_integrity_enqueue_upd ON public.classes;
CREATE TRIGGER trg_classes_integrity_enqueue_upd
AFTER UPDATE ON public.classes
FOR EACH ROW
WHEN (
   OLD.department_id IS DISTINCT FROM NEW.department_id
OR OLD.program IS DISTINCT FROM NEW.program
OR OLD.regulation IS DISTINCT FROM NEW.regulation
OR OLD.academic_year IS DISTINCT FROM NEW.academic_year
OR OLD.semester IS DISTINCT FROM NEW.semester
OR OLD.is_active IS DISTINCT FROM NEW.is_active
OR OLD.status IS DISTINCT FROM NEW.status
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── subjects: ownership/lifecycle mutations re-sweep faculty wirings ─────
DROP TRIGGER IF EXISTS trg_subjects_integrity_enqueue ON public.subjects;
CREATE TRIGGER trg_subjects_integrity_enqueue
AFTER INSERT ON public.subjects
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_subjects_integrity_enqueue_upd ON public.subjects;
CREATE TRIGGER trg_subjects_integrity_enqueue_upd
AFTER UPDATE ON public.subjects
FOR EACH ROW
WHEN (
   OLD.department_id IS DISTINCT FROM NEW.department_id
OR OLD.is_active IS DISTINCT FROM NEW.is_active
OR OLD.label IS DISTINCT FROM NEW.label
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── subject_faculty_wirings: wiring changes hit the faculty (I-11/I-12) ────
DROP TRIGGER IF EXISTS trg_subject_faculty_wirings_integrity_enqueue ON public.subject_faculty_wirings;
CREATE TRIGGER trg_subject_faculty_wirings_integrity_enqueue
AFTER INSERT ON public.subject_faculty_wirings
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_subject_faculty_wirings_integrity_enqueue_upd ON public.subject_faculty_wirings;
CREATE TRIGGER trg_subject_faculty_wirings_integrity_enqueue_upd
AFTER UPDATE ON public.subject_faculty_wirings
FOR EACH ROW
WHEN (
   OLD.faculty_id IS DISTINCT FROM NEW.faculty_id
OR OLD.offering_id IS DISTINCT FROM NEW.offering_id
OR OLD.wiring_role IS DISTINCT FROM NEW.wiring_role
OR OLD.is_active IS DISTINCT FROM NEW.is_active
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── timetable_slots: slot conflicts (I-14) + attendance source ────────────
DROP TRIGGER IF EXISTS trg_timetable_slots_integrity_enqueue ON public.timetable_slots;
CREATE TRIGGER trg_timetable_slots_integrity_enqueue
AFTER INSERT ON public.timetable_slots
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_timetable_slots_integrity_enqueue_upd ON public.timetable_slots;
CREATE TRIGGER trg_timetable_slots_integrity_enqueue_upd
AFTER UPDATE ON public.timetable_slots
FOR EACH ROW
WHEN (
   OLD.offering_id IS DISTINCT FROM NEW.offering_id
OR OLD.section_id IS DISTINCT FROM NEW.section_id
OR OLD.day_of_week IS DISTINCT FROM NEW.day_of_week
OR OLD.period_no IS DISTINCT FROM NEW.period_no
OR OLD.room_code IS DISTINCT FROM NEW.room_code
OR OLD.is_active IS DISTINCT FROM NEW.is_active
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── class_periods: timetable source changes (I-15 re-sweep) ───────────────
DROP TRIGGER IF EXISTS trg_class_periods_integrity_enqueue ON public.class_periods;
CREATE TRIGGER trg_class_periods_integrity_enqueue
AFTER INSERT ON public.class_periods
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_class_periods_integrity_enqueue_upd ON public.class_periods;
CREATE TRIGGER trg_class_periods_integrity_enqueue_upd
AFTER UPDATE ON public.class_periods
FOR EACH ROW
WHEN (
   OLD.class_id IS DISTINCT FROM NEW.class_id
OR OLD.faculty_id IS DISTINCT FROM NEW.faculty_id
OR OLD.period_no IS DISTINCT FROM NEW.period_no
OR OLD.day_of_week IS DISTINCT FROM NEW.day_of_week
OR OLD.slot_status IS DISTINCT FROM NEW.slot_status
OR OLD.substitute_faculty_id IS DISTINCT FROM NEW.substitute_faculty_id
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── attendance_records: session source/eligibility mutations (I-15) ───────
DROP TRIGGER IF EXISTS trg_attendance_records_integrity_enqueue ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_integrity_enqueue
AFTER INSERT ON public.attendance_records
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_attendance_records_integrity_enqueue_upd ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_integrity_enqueue_upd
AFTER UPDATE ON public.attendance_records
FOR EACH ROW
WHEN (
   OLD.class_id IS DISTINCT FROM NEW.class_id
OR OLD.period_no IS DISTINCT FROM NEW.period_no
OR OLD.status IS DISTINCT FROM NEW.status
OR OLD.direction IS DISTINCT FROM NEW.direction
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

-- ── hostel_room_allotments: allocation lifecycle (I-09) ───────────────────
DROP TRIGGER IF EXISTS trg_hostel_room_allotments_integrity_enqueue ON public.hostel_room_allotments;
CREATE TRIGGER trg_hostel_room_allotments_integrity_enqueue
AFTER INSERT ON public.hostel_room_allotments
FOR EACH ROW EXECUTE FUNCTION public.fn_enqueue_integrity_check();

DROP TRIGGER IF EXISTS trg_hostel_room_allotments_integrity_enqueue_upd ON public.hostel_room_allotments;
CREATE TRIGGER trg_hostel_room_allotments_integrity_enqueue_upd
AFTER UPDATE ON public.hostel_room_allotments
FOR EACH ROW
WHEN (
   OLD.student_id IS DISTINCT FROM NEW.student_id
OR OLD.room_number IS DISTINCT FROM NEW.room_number
OR OLD.block IS DISTINCT FROM NEW.block
OR OLD.vacated_at IS DISTINCT FROM NEW.vacated_at
)
EXECUTE FUNCTION public.fn_enqueue_integrity_check();

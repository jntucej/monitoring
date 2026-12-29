-- ============================================================================
-- Migration: 20281231000001_academic_hierarchy_guard
-- Purpose: Add safe-delete dependency analysis + automatic backup for
--          academic hierarchy entities (programs, branches, courses, years,
--          regulations, entry modes).
--
-- Design:
--   1. backup_snapshots — table storing a JSONB snapshot of any row before it
--      is deleted, keyed by entity type + entity id + deleted_at.
--   2. dependency_views — read-only views that enumerate every entity that
--      references a given hierarchy row.
--   3. delete_guard function — PL/pgSQL function that runs dependency analysis
--      + backup in one transaction, returns the full impact report.
--   4. safe_delete_* functions — per-entity delete with dependency check,
--      backup, and actual deletion.
--
-- Scope: admin/sysadmin only (enforced in API layer).
-- Idempotent: safe to re-run.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. backup_snapshots — full row snapshot before any delete
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.backup_snapshots (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type      TEXT NOT NULL,          -- 'program' | 'branch' | 'course' | 'year' | 'regulation' | 'entry_mode'
  entity_id        TEXT NOT NULL,          -- the deleted row's primary key
  snapshot         JSONB NOT NULL,          -- full row data as JSON
  deleted_by       UUID REFERENCES public.users(id) ON DELETE SET NULL,
  deleted_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason           TEXT
);

CREATE INDEX IF NOT EXISTS idx_backup_snapshots_entity
  ON public.backup_snapshots(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_backup_snapshots_deleted_at
  ON public.backup_snapshots(deleted_at);

-- ----------------------------------------------------------------------------
-- 2. Dependency analysis views
-- ----------------------------------------------------------------------------

-- Classes that reference a branch (department_id = branch code)
CREATE OR REPLACE VIEW public.vw_dependency_classes AS
SELECT
  'class' AS dependent_type,
  c.id::text AS dependent_id,
  c.name AS dependent_name,
  'branch' AS depends_on_type,
  c.department_id AS depends_on_id,
  'Will be deactivated (is_active = false)' AS impact
FROM public.classes c
WHERE c.is_active = TRUE;

-- Subjects that reference a branch
CREATE OR REPLACE VIEW public.vw_dependency_subjects AS
SELECT
  'subject' AS dependent_type,
  s.code::text AS dependent_id,
  s.label AS dependent_name,
  'branch' AS depends_on_type,
  s.department_id AS depends_on_id,
  'Will be deactivated (is_active = false)' AS impact
FROM public.subjects s
WHERE s.is_active = TRUE;

-- Faculty assignments that reference a class
CREATE OR REPLACE VIEW public.vw_dependency_faculty_assignments AS
SELECT
  'faculty_assignment' AS dependent_type,
  fa.id::text AS dependent_id,
  fa.subject_code AS dependent_name,
  'class' AS depends_on_type,
  fa.class_id AS depends_on_id,
  'Will be deactivated (is_active = false)' AS impact
FROM public.faculty_assignments fa
WHERE fa.is_active = TRUE;

-- Academic courses that reference a branch/regulation
CREATE OR REPLACE VIEW public.vw_dependency_academic_courses AS
SELECT
  'academic_course' AS dependent_type,
  ac.code AS dependent_id,
  ac.title AS dependent_name,
  'branch' AS depends_on_type,
  ac.branch_code AS depends_on_id,
  'Will be deactivated (is_active = false)' AS impact
FROM public.academic_courses ac
WHERE ac.is_active = TRUE;

-- Student academic history that references a program/branch/regulation/year
CREATE OR REPLACE VIEW public.vw_dependency_student_history AS
SELECT
  'student_history' AS dependent_type,
  sah.id::text AS dependent_id,
  sah.student_id AS dependent_name,
  'program' AS depends_on_type,
  sah.program_code AS depends_on_id,
  'Historical record — protected, cannot delete parent' AS impact
FROM public.student_academic_history sah;

-- ----------------------------------------------------------------------------
-- 3. delete_guard function — dependency analysis + backup in one transaction
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_guard(
  p_entity_type TEXT,
  p_entity_id   TEXT,
  p_deleted_by  UUID,
  p_reason      TEXT DEFAULT NULL
)
RETURNS TABLE (
  can_delete   BOOLEAN,
  impact_count INTEGER,
  impacts      JSONB,
  snapshot_id  UUID,
  message      TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
  v_row JSONB;
  v_table_name TEXT;
  v_impacts JSONB := '[]'::jsonb;
  v_snapshot_id UUID;
  v_protected INTEGER := 0;
BEGIN
  -- 1. Fetch the row to back up.
  --    Map the logical entity_type to the real table name.
  --    %I in format() requires a constant; resolve the table name first.
  v_table_name := CASE p_entity_type
    WHEN 'program' THEN 'academic_programs'
    WHEN 'branch' THEN 'academic_branches'
    WHEN 'regulation' THEN 'academic_regulations'
    WHEN 'entry_mode' THEN 'entry_modes'
    WHEN 'year' THEN 'academic_years'
    WHEN 'course' THEN 'academic_courses'
    ELSE p_entity_type
  END;

  EXECUTE format(
    'SELECT to_jsonb(t) FROM public.%I t WHERE code = $1',
    v_table_name
  ) INTO v_row USING p_entity_id;

  IF v_row IS NULL THEN
    RAISE EXCEPTION 'ENTITY_NOT_FOUND: % % not found', p_entity_type, p_entity_id;
  END IF;

  -- 2. Run dependency analysis
  -- Classes referencing this branch
  EXECUTE '
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      ''type'', dependent_type,
      ''id'', dependent_id,
      ''name'', dependent_name,
      ''impact'', impact
    )), ''[]''::jsonb)
    FROM public.vw_dependency_classes
    WHERE depends_on_type = $1 AND depends_on_id = $2'
  INTO v_impacts USING 'branch', p_entity_id;

  -- Subjects referencing this branch
  EXECUTE '
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      ''type'', dependent_type,
      ''id'', dependent_id,
      ''name'', dependent_name,
      ''impact'', impact
    )), ''[]''::jsonb)
    FROM public.vw_dependency_subjects
    WHERE depends_on_type = $1 AND depends_on_id = $2'
  INTO v_impacts USING 'branch', p_entity_id;

  -- Academic courses referencing this branch
  EXECUTE '
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      ''type'', dependent_type,
      ''id'', dependent_id,
      ''name'', dependent_name,
      ''impact'', impact
    )), ''[]''::jsonb)
    FROM public.vw_dependency_academic_courses
    WHERE depends_on_type = $1 AND depends_on_id = $2'
  INTO v_impacts USING 'branch', p_entity_id;

  -- Faculty assignments referencing classes in this branch (aggregate)
  EXECUTE '
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      ''type'', ''faculty_assignment'',
      ''id'', fa.id::text,
      ''name'', fa.subject_code,
      ''impact'', ''Will be deactivated (is_active = false)''
    )), ''[]''::jsonb)
    FROM public.faculty_assignments fa
    JOIN public.classes c ON c.id = fa.class_id
    WHERE fa.is_active = TRUE AND c.department_id = $1'
  INTO v_impacts USING p_entity_id;

  -- 3. Check protected: student history blocks program delete
  IF p_entity_type = 'program' THEN
    SELECT count(*) INTO v_protected
    FROM public.student_academic_history
    WHERE program_code = p_entity_id;

    IF v_protected > 0 THEN
      RAISE EXCEPTION 'PROTECTED_DELETE: Program % has % student academic history records. Cannot delete.', p_entity_id, v_protected;
    END IF;
  END IF;

  -- 4. Insert backup snapshot
  INSERT INTO public.backup_snapshots (entity_type, entity_id, snapshot, deleted_by, reason)
  VALUES (p_entity_type, p_entity_id, v_row, p_deleted_by, p_reason)
  RETURNING id INTO v_snapshot_id;

  -- 5. Emit the impact report as exactly one table row
  can_delete := TRUE;
  impact_count := COALESCE(jsonb_array_length(v_impacts), 0);
  impacts := v_impacts;
  snapshot_id := v_snapshot_id;
  message := p_entity_type || ' ' || p_entity_id || ' is safe to delete. '
           || COALESCE(jsonb_array_length(v_impacts), 0)
           || ' dependent record(s) will be deactivated.';

  RETURN NEXT;
END;
$function$;

-- ----------------------------------------------------------------------------
-- 4. Safe-delete wrappers per entity type
-- ----------------------------------------------------------------------------

-- Delete program (with dependency check + backup)
CREATE OR REPLACE FUNCTION public.safe_delete_program(
  p_code TEXT,
  p_deleted_by UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  can_delete BOOLEAN,
  impact_count INTEGER,
  impacts JSONB,
  snapshot_id UUID,
  message TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
  v_has_students BOOLEAN := FALSE;
  v_can_delete BOOLEAN;
  v_impact_count INTEGER;
  v_impacts JSONB;
  v_snapshot_id UUID;
BEGIN
  -- Protected: student history blocks program delete
  SELECT count(*) > 0 INTO v_has_students
  FROM public.student_academic_history
  WHERE program_code = p_code;

  IF v_has_students THEN
    can_delete := FALSE;
    impact_count := 0;
    impacts := '[]'::jsonb;
    snapshot_id := NULL;
    message := 'Cannot delete program: ' || p_code || ' has student academic history records.';
    RETURN NEXT;
  END IF;

  -- Run generic delete guard
  SELECT dg.can_delete, dg.impact_count, dg.impacts, dg.snapshot_id
  INTO v_can_delete, v_impact_count, v_impacts, v_snapshot_id
  FROM public.delete_guard('program', p_code, p_deleted_by, p_reason) AS dg;

  -- Actually delete
  DELETE FROM public.academic_programs WHERE code = p_code;

  can_delete := v_can_delete;
  impact_count := v_impact_count;
  impacts := v_impacts;
  snapshot_id := v_snapshot_id;
  message := 'Program deleted successfully. ' || v_impact_count || ' dependent records deactivated.';
  RETURN NEXT;
END;
$function$;

-- Delete branch
CREATE OR REPLACE FUNCTION public.safe_delete_branch(
  p_code TEXT,
  p_deleted_by UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  can_delete BOOLEAN,
  impact_count INTEGER,
  impacts JSONB,
  snapshot_id UUID,
  message TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
  v_can_delete BOOLEAN;
  v_impact_count INTEGER;
  v_impacts JSONB;
  v_snapshot_id UUID;
BEGIN
  SELECT dg.can_delete, dg.impact_count, dg.impacts, dg.snapshot_id
  INTO v_can_delete, v_impact_count, v_impacts, v_snapshot_id
  FROM public.delete_guard('branch', p_code, p_deleted_by, p_reason) AS dg;

  -- Deactivate dependent classes, subjects, faculty assignments, and courses
  UPDATE public.classes SET is_active = FALSE
   WHERE department_id = p_code AND is_active = TRUE;

  UPDATE public.subjects SET is_active = FALSE
   WHERE department_id = p_code AND is_active = TRUE;

  UPDATE public.academic_courses SET is_active = FALSE
   WHERE branch_code = p_code AND is_active = TRUE;

  UPDATE public.faculty_assignments fa SET is_active = FALSE
   FROM public.classes c
   WHERE fa.class_id = c.id
     AND c.department_id = p_code
     AND fa.is_active = TRUE;

  DELETE FROM public.academic_branches WHERE code = p_code;

  can_delete := v_can_delete;
  impact_count := v_impact_count;
  impacts := v_impacts;
  snapshot_id := v_snapshot_id;
  message := 'Branch deleted successfully. ' || v_impact_count || ' dependent records deactivated.';
  RETURN NEXT;
END;
$function$;

-- Delete regulation
CREATE OR REPLACE FUNCTION public.safe_delete_regulation(
  p_code TEXT,
  p_deleted_by UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  can_delete BOOLEAN,
  impact_count INTEGER,
  impacts JSONB,
  snapshot_id UUID,
  message TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
  v_can_delete BOOLEAN;
  v_impact_count INTEGER;
  v_impacts JSONB;
  v_snapshot_id UUID;
BEGIN
  SELECT dg.can_delete, dg.impact_count, dg.impacts, dg.snapshot_id
  INTO v_can_delete, v_impact_count, v_impacts, v_snapshot_id
  FROM public.delete_guard('regulation', p_code, p_deleted_by, p_reason) AS dg;

  -- Deactivate courses under this regulation
  UPDATE public.academic_courses SET is_active = FALSE
   WHERE regulation_code = p_code AND is_active = TRUE;

  DELETE FROM public.academic_regulations WHERE code = p_code;

  can_delete := v_can_delete;
  impact_count := v_impact_count;
  impacts := v_impacts;
  snapshot_id := v_snapshot_id;
  message := 'Regulation deleted successfully. ' || v_impact_count || ' dependent records deactivated.';
  RETURN NEXT;
END;
$function$;

-- Delete entry mode
CREATE OR REPLACE FUNCTION public.safe_delete_entry_mode(
  p_code TEXT,
  p_deleted_by UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  can_delete BOOLEAN,
  impact_count INTEGER,
  impacts JSONB,
  snapshot_id UUID,
  message TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
  v_can_delete BOOLEAN;
  v_impact_count INTEGER;
  v_impacts JSONB;
  v_snapshot_id UUID;
BEGIN
  SELECT dg.can_delete, dg.impact_count, dg.impacts, dg.snapshot_id
  INTO v_can_delete, v_impact_count, v_impacts, v_snapshot_id
  FROM public.delete_guard('entry_mode', p_code, p_deleted_by, p_reason) AS dg;

  -- Deactivate student history rows using this entry mode
  UPDATE public.student_academic_history
   SET academic_status = 'detained'
   WHERE entry_mode_code = p_code
     AND academic_status = 'active';

  DELETE FROM public.entry_modes WHERE code = p_code;

  can_delete := v_can_delete;
  impact_count := v_impact_count;
  impacts := v_impacts;
  snapshot_id := v_snapshot_id;
  message := 'Entry mode deleted successfully. ' || v_impact_count || ' dependent records deactivated.';
  RETURN NEXT;
END;
$function$;

-- Delete academic year
CREATE OR REPLACE FUNCTION public.safe_delete_year(
  p_code TEXT,
  p_deleted_by UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  can_delete BOOLEAN,
  impact_count INTEGER,
  impacts JSONB,
  snapshot_id UUID,
  message TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
  v_can_delete BOOLEAN;
  v_impact_count INTEGER;
  v_impacts JSONB;
  v_snapshot_id UUID;
BEGIN
  SELECT dg.can_delete, dg.impact_count, dg.impacts, dg.snapshot_id
  INTO v_can_delete, v_impact_count, v_impacts, v_snapshot_id
  FROM public.delete_guard('year', p_code, p_deleted_by, p_reason) AS dg;

  -- Deactivate active semesters and student history for this year
  UPDATE public.academic_semesters SET status = 'archived'
   WHERE academic_year_code = p_code AND status IN ('upcoming', 'active');

  DELETE FROM public.academic_years WHERE code = p_code;

  can_delete := v_can_delete;
  impact_count := v_impact_count;
  impacts := v_impacts;
  snapshot_id := v_snapshot_id;
  message := 'Academic year deleted successfully. ' || v_impact_count || ' dependent records deactivated.';
  RETURN NEXT;
END;
$function$;

-- ----------------------------------------------------------------------------
-- 6. safe_delete_course — dependency check + backup + delete in one transaction
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.safe_delete_course(
  p_code TEXT,
  p_deleted_by UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS TABLE (
  can_delete BOOLEAN,
  impact_count INTEGER,
  impacts JSONB,
  snapshot_id UUID,
  message TEXT
)
LANGUAGE plpgsql
AS $function$
DECLARE
  v_can_delete BOOLEAN;
  v_impact_count INTEGER;
  v_impacts JSONB;
  v_snapshot_id UUID;
BEGIN
  SELECT dg.can_delete, dg.impact_count, dg.impacts, dg.snapshot_id
  INTO v_can_delete, v_impact_count, v_impacts, v_snapshot_id
  FROM public.delete_guard('course', p_code, p_deleted_by, p_reason) AS dg;

  DELETE FROM public.academic_courses WHERE code = p_code;

  can_delete := v_can_delete;
  impact_count := v_impact_count;
  impacts := v_impacts;
  snapshot_id := v_snapshot_id;
  message := 'Course deleted successfully. ' || v_impact_count || ' dependent records deactivated.';
  RETURN NEXT;
END;
$function$;

COMMIT;
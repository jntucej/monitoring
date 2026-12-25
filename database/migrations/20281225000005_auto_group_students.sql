-- 20281225000005_auto_group_students.sql (fixed)
-- Auto-group every active student into their branch/year/section class.
-- Idempotent. Dedupes duplicate classes (same name+year+section).

\set ON_ERROR_STOP 1
BEGIN;

-- ── 0. dedupe existing classes: keep the one with faculty/timetable, remove orphan dupes ──
DELETE FROM classes a
WHERE a.is_active
  AND NOT EXISTS (SELECT 1 FROM faculty_assignments fa WHERE fa.class_id = a.id::uuid AND fa.is_active)
  AND NOT EXISTS (SELECT 1 FROM class_periods cp WHERE cp.class_id = a.id::uuid AND cp.slot_status IN ('SCHEDULED','CONFIRMED'))
  AND a.id::text != (
    SELECT c2.id::text FROM classes c2
    WHERE c2.name = a.name AND c2.year = a.year AND c2.section = a.section AND c2.is_active
    ORDER BY EXISTS(SELECT 1 FROM faculty_assignments fa2 WHERE fa2.class_id=c2.id::uuid AND fa2.is_active) DESC,
             EXISTS(SELECT 1 FROM class_periods cp2 WHERE cp2.class_id=c2.id::uuid AND cp2.slot_status IN ('SCHEDULED','CONFIRMED')) DESC,
             c2.created_at ASC
    LIMIT 1
  );

-- ── 1. link students to their class (match by name+year+section, prefer the populated one) ──
UPDATE student_details sd SET class_id = c.id::uuid
FROM (
  SELECT DISTINCT ON (name, year, section) id, name, year, section
  FROM classes
  WHERE is_active
  ORDER BY name, year, section,
    EXISTS(SELECT 1 FROM faculty_assignments fa WHERE fa.class_id=classes.id::uuid AND fa.is_active) DESC,
    EXISTS(SELECT 1 FROM class_periods cp WHERE cp.class_id=classes.id::uuid AND cp.slot_status IN ('SCHEDULED','CONFIRMED')) DESC,
    created_at ASC
) c
WHERE sd.class_id IS NULL
  AND sd.branch IS NOT NULL
  AND sd.year IS NOT NULL
  AND c.name = upper(COALESCE(sd.branch,'XX')) || ' ' || coalesce(sd.year::text,'?') || coalesce(sd.section,'A')
  AND c.year = coalesce(sd.year,0)
  AND c.section = coalesce(sd.section,'A');

-- ── 2. create missing classes, then link ──
INSERT INTO classes (id, department_id, name, year, section, program, regulation, academic_year, semester, is_active)
SELECT
  gen_random_uuid(),
  (SELECT d.id FROM departments d WHERE d.code = upper(COALESCE(sd.branch,'XX')) LIMIT 1),
  upper(COALESCE(sd.branch,'XX')) || ' ' || coalesce(sd.year::text,'?') || coalesce(sd.section,'A'),
  coalesce(sd.year, 0),
  coalesce(sd.section, 'A'),
  upper(COALESCE(sd.branch,'XX')),
  'R25',
  '2026-27',
  CASE WHEN coalesce(sd.year,0) >= 3 THEN 2 ELSE 1 END,
  true
FROM (
  SELECT DISTINCT ON (branch, year, section) branch, year, section
  FROM student_details
  WHERE lifecycle_status='CURRENT' AND class_id IS NULL AND branch IS NOT NULL AND year IS NOT NULL
  ORDER BY branch, year, section
) sd
WHERE NOT EXISTS (
  SELECT 1 FROM classes c
  WHERE c.name = upper(COALESCE(sd.branch,'XX')) || ' ' || coalesce(sd.year::text,'?') || coalesce(sd.section,'A')
    AND c.year = coalesce(sd.year,0) AND c.section = coalesce(sd.section,'A') AND c.is_active
);

UPDATE student_details sd SET class_id = c.id::uuid
FROM classes c
WHERE sd.class_id IS NULL
  AND sd.branch IS NOT NULL
  AND sd.year IS NOT NULL
  AND c.name = upper(COALESCE(sd.branch,'XX')) || ' ' || coalesce(sd.year::text,'?') || coalesce(sd.section,'A')
  AND c.year = coalesce(sd.year,0)
  AND c.section = coalesce(sd.section,'A')
  AND c.is_active;

-- ── 3. enroll into rosters: section_id stays NULL (class_sections is a sparse
--      secondary table; section_id was a stale class id anyway — removed in
--      migration 20281225000005_schema). student_id is the real join.
INSERT INTO class_rosters (id, tenant_id, section_id, student_id, source, enrolled_at)
SELECT
  md5('roster-' || c.id::text || '-' || sd.user_id::text)::uuid,
  '00000000-0000-0000-0000-000000000000'::uuid,
  NULL,
  sd.user_id::uuid,
  'AUTO_GROUPED',
  NOW()
FROM student_details sd
JOIN classes c ON c.name = upper(COALESCE(sd.branch,'XX')) || ' ' || coalesce(sd.year::text,'?') || coalesce(sd.section,'A')
   AND c.year = coalesce(sd.year,0) AND c.section = coalesce(sd.section,'A') AND c.is_active
WHERE sd.lifecycle_status = 'CURRENT'
  AND sd.class_id = c.id::uuid
  AND sd.user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM class_rosters cr WHERE cr.student_id = sd.user_id::uuid AND cr.removed_at IS NULL
  )
ON CONFLICT (id) DO NOTHING;

-- ── 4. accountability gap notifications (deduped via block_key) ────────────
DO $$
DECLARE
  v_sysadmin uuid;
BEGIN
  SELECT id INTO v_sysadmin
  FROM users
  WHERE 'sysadmin' = ANY (
    SELECT role FROM user_roles ur WHERE ur.user_id = users.id
  )
    AND status = 'ACTIVE'
    AND deleted_at IS NULL
  ORDER BY created_at
  LIMIT 1;
  IF v_sysadmin IS NULL THEN
    v_sysadmin := '00000000-0000-0000-0000-000000000001'::uuid;
  END IF;

  -- 4a. department without an active HOD appointment
  INSERT INTO notifications (id, type, priority, title, message, recipient_id, recipient_type, channels, data, event_type, scope, block_key, created_at)
  SELECT
    md5('gap-hod-' || d.id::text || '-' || to_char(NOW(),'YYYYMM'))::text,
    'accountability',
    'high',
    'Department has no active HOD',
    'Department ' || d.name || ' has no active HOD appointment. HOD is required to configure timetables and approve academic records.',
    v_sysadmin::text,
    'user',
    ARRAY['in_app'],
    jsonb_build_object('department_id', d.id::text, 'code', d.code, 'gap', 'HOD_MISSING'),
    'class_config_gap',
    'dept',
    'gap-hod-' || d.id::text,
    NOW()
  FROM departments d
  WHERE NOT EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.appointment_type IN ('hod','HOD')
      AND a.scope_id = d.code
      AND a.status = 'active'
      AND (a.valid_until IS NULL OR a.valid_until > NOW())
  )
  AND NOT EXISTS (
    SELECT 1 FROM notifications n
    WHERE n.block_key = 'gap-hod-' || d.id::text AND n.event_type = 'class_config_gap'
  );

  -- 4b. class with no active faculty assignments
  INSERT INTO notifications (id, type, priority, title, message, recipient_id, recipient_type, channels, data, event_type, scope, block_key, created_at)
  SELECT
    md5('gap-faculty-' || c.id::text || '-' || to_char(NOW(),'YYYYMM'))::text,
    'accountability',
    'high',
    'Class has no active faculty',
    'Class ' || c.name || ' has no active faculty assignments. Assign subject faculty before attendance can be taken.',
    v_sysadmin::text,
    'user',
    ARRAY['in_app'],
    jsonb_build_object('class_id', c.id::text, 'class_name', c.name, 'year', c.year, 'section', c.section, 'gap', 'FACULTY_MISSING'),
    'class_config_gap',
    'class',
    'gap-faculty-' || c.id::text,
    NOW()
  FROM classes c
  WHERE c.is_active
    AND NOT EXISTS (
      SELECT 1 FROM faculty_assignments fa WHERE fa.class_id = c.id::uuid AND fa.is_active
    )
    AND NOT EXISTS (
      SELECT 1 FROM notifications n
      WHERE n.block_key = 'gap-faculty-' || c.id::text AND n.event_type = 'class_config_gap'
    );

  -- 4c. class with no scheduled periods
  INSERT INTO notifications (id, type, priority, title, message, recipient_id, recipient_type, channels, data, event_type, scope, block_key, created_at)
  SELECT
    md5('gap-timetable-' || c.id::text || '-' || to_char(NOW(),'YYYYMM'))::text,
    'accountability',
    'medium',
    'Class has no timetable',
    'Class ' || c.name || ' has no scheduled class periods. HOD/faculty must wire the timetable.',
    v_sysadmin::text,
    'user',
    ARRAY['in_app'],
    jsonb_build_object('class_id', c.id::text, 'class_name', c.name, 'year', c.year, 'section', c.section, 'gap', 'TIMETABLE_MISSING'),
    'class_config_gap',
    'class',
    'gap-timetable-' || c.id::text,
    NOW()
  FROM classes c
  WHERE c.is_active
    AND NOT EXISTS (
      SELECT 1 FROM class_periods cp WHERE cp.class_id = c.id::uuid AND cp.slot_status IN ('SCHEDULED','CONFIRMED')
    )
    AND NOT EXISTS (
      SELECT 1 FROM notifications n
      WHERE n.block_key = 'gap-timetable-' || c.id::text AND n.event_type = 'class_config_gap'
    );

  -- 4d. students that could NOT be auto-grouped (unknown branch/year)
  DECLARE
    v_count int;
    v_rolls text[];
  BEGIN
    SELECT count(*) INTO v_count
    FROM student_details WHERE lifecycle_status='CURRENT' AND (branch IS NULL OR year IS NULL);
    IF v_count > 0 THEN
      SELECT array_agg(roll) INTO v_rolls
      FROM student_details WHERE lifecycle_status='CURRENT' AND (branch IS NULL OR year IS NULL) LIMIT 500;
      IF NOT EXISTS (
        SELECT 1 FROM notifications n
        WHERE n.block_key = 'gap-unclassified-students' AND n.event_type = 'class_config_gap'
      ) THEN
        INSERT INTO notifications (id, type, priority, title, message, recipient_id, recipient_type, channels, data, event_type, scope, block_key, created_at)
        VALUES
          (md5('gap-unclassified-' || to_char(NOW(),'YYYYMM'))::text,
           'accountability','medium',
           'Students not auto-grouped into a class',
           'There are CURRENT students with unknown branch/year who could not be assigned to a class. Manual review needed.',
           v_sysadmin::text, 'user', ARRAY['in_app'],
           jsonb_build_object('count', v_count, 'rolls', v_rolls, 'gap', 'UNCLASSIFIED_STUDENTS'),
           'class_config_gap', 'unclassified', 'gap-unclassified-students', NOW());
      END IF;
    END IF;
  END;
END $$;

-- ── summary ─────────────────────────────────────────────────────────────────
SELECT 'students with class_id' AS step, count(*)::text AS value
FROM student_details WHERE lifecycle_status='CURRENT' AND class_id IS NOT NULL;
SELECT 'roster rows (total active)', count(*)::text FROM class_rosters WHERE removed_at IS NULL;
SELECT 'classes active', count(*)::text FROM classes WHERE is_active;
SELECT 'gaps: HOD-missing depts', count(*)::text FROM departments d
 WHERE NOT EXISTS (SELECT 1 FROM appointments a WHERE a.appointment_type IN ('hod','HOD') AND a.scope_id=d.code AND a.status='active' AND (a.valid_until IS NULL OR a.valid_until>NOW()));
SELECT 'gaps: faculty-missing classes', count(*)::text FROM classes c WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM faculty_assignments fa WHERE fa.class_id=c.id::uuid AND fa.is_active);
SELECT 'gaps: timetable-missing classes', count(*)::text FROM classes c WHERE c.is_active AND NOT EXISTS (SELECT 1 FROM class_periods cp WHERE cp.class_id=c.id::uuid AND cp.slot_status IN ('SCHEDULED','CONFIRMED'));
SELECT 'gaps: unclassified CURRENT students', count(*)::text FROM student_details WHERE lifecycle_status='CURRENT' AND (branch IS NULL OR year IS NULL);

DO $$
DECLARE has_filename BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='filename') INTO has_filename;
  IF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20281225000005','20281225000005_auto_group_students.sql',NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20281225000005', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END $$;

COMMIT;

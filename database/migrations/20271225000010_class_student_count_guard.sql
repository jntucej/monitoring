-- ============================================================================
-- Harden fn_maintain_class_student_count against class-less student rows.
--
-- Root cause (the second rollback cascade the import pipeline hits): a
-- freshly imported student_details row has only roll + year populated;
-- department + section are NULL. The trigger computed
--   class_key = NEW.department || ':' || NEW.year || ':' || NEW.section
-- which is NULL for such a row, violating class_student_counts.class_key
-- NOT NULL — and because the trigger fires BEFORE the commit, the whole
-- batch transaction rolled back (the "one bad row kills 3000" bug).
--
-- Fix: a student not yet assigned to a class has NO class count to maintain.
-- The trigger must early-return when department or section is NULL. This is a
-- pure safety guard — it does NOT change behavior for normal class-assigned
-- students (department + section present), so existing counts stay correct.
-- ============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.fn_maintain_class_student_count()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF (TG_OP = 'UPDATE'
        AND (OLD.department, OLD.year, OLD.section) IS NOT DISTINCT FROM (NEW.department, NEW.year, NEW.section)) THEN
      RETURN COALESCE(NEW, OLD);
    END IF;

    -- D-P-IMPROVE: a student with no class assignment (department or section
    -- NULL) has no class count to maintain. Skip the counter write instead of
    -- building a NULL class_key (which violated NOT NULL and rolled back the
    -- whole import transaction).
    IF NEW.department IS NULL OR NEW.section IS NULL THEN
      RETURN COALESCE(NEW, OLD);
    END IF;

    INSERT INTO public.class_student_counts
      (class_key, department, year, section, student_count, updated_at)
    VALUES
      (NEW.department || ':' || NEW.year || ':' || NEW.section,
       NEW.department, NEW.year, NEW.section,
       CASE WHEN TG_OP = 'INSERT' THEN 1 ELSE 0 END,
       now())
    ON CONFLICT (class_key) DO UPDATE SET
      student_count = public.class_student_counts.student_count
        + CASE WHEN TG_OP = 'INSERT' THEN 1 ELSE 0 END,
      updated_at    = now();
  END IF;

  IF TG_OP IN ('DELETE', 'UPDATE') THEN
    UPDATE public.class_student_counts
       SET student_count = GREATEST(
             student_count - CASE WHEN TG_OP = 'DELETE' THEN 1 ELSE 0 END, 0),
           updated_at = now()
     WHERE class_key =
       COALESCE(
         CASE WHEN TG_OP = 'DELETE'
           THEN OLD.department || ':' || OLD.year || ':' || OLD.section
           ELSE NULL
         END,
         CASE WHEN TG_OP = 'UPDATE'
              AND (OLD.department, OLD.year, OLD.section) IS DISTINCT FROM
                  (NEW.department, NEW.year, NEW.section)
           THEN OLD.department || ':' || OLD.year || ':' || OLD.section
           ELSE NULL
         END
       );
  END IF;

  RETURN COALESCE(NEW, OLD);
END
$function$;

COMMENT ON FUNCTION public.fn_maintain_class_student_count() IS
  'Maintains class_student_counts. D-P-IMPROVE (20271225000010): early-returns '
  'when department or section is NULL (a student not yet class-assigned) so the '
  'CSV import pipeline no longer rolls back on class-less rows.';

-- ----------------------------------------------------------------------------
-- Record the migration
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  has_filename BOOLEAN;
  has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'filename'
  ) INTO has_filename;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'checksum'
  ) INTO has_checksum;

  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20271225000010', '20271225000010_class_student_count_guard.sql', NOW(),
            md5('20271225000010_class_student_count_guard'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20271225000010', '20271225000010_class_student_count_guard.sql', NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20271225000010', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END
$$;

COMMIT;

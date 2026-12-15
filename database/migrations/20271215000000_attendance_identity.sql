-- Attendance identity: class_id on student_details + audit columns on classes
-- Idempotent: IF NOT EXISTS guards, safe to re-run.

BEGIN;

-- 1. Link students to their assigned class via classes(id)
ALTER TABLE IF EXISTS public.student_details
  ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL;

-- 2. Add audit columns to classes (who created / last modified)
ALTER TABLE IF EXISTS public.classes
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_modified_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

-- 3. (Optional) Seed audit data if classes row lacks created_by — link to the
--    class_teacher_id if that user exists, otherwise leave NULL.
UPDATE public.classes
   SET created_by = (
     SELECT u.id FROM public.users u
      WHERE u.id = classes.class_teacher_id
      LIMIT 1
   ),
       last_modified_by = (
     SELECT u.id FROM public.users u
      WHERE u.id = classes.class_teacher_id
      LIMIT 1
   )
 WHERE created_by IS NULL;

COMMIT;

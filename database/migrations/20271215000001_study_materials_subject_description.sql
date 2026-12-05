-- Additive columns so the study-materials feed can carry the subject and a
-- short description the faculty/student UI already renders. The base table
-- (20270116000001) only had title/url/kind; the later duplicate CREATE TABLE
-- in 20270131000032 was a no-op because the table already existed, so its
-- subject_code/file_url/description columns never landed. This migration
-- repairs that drift without touching existing rows.
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS subject_code TEXT;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS description TEXT;

CREATE INDEX IF NOT EXISTS idx_materials_subject
  ON public.study_materials (class_id, subject_code)
  WHERE subject_code IS NOT NULL;

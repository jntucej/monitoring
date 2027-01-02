-- Migration: 20290116000001_syllabus_units.sql
--
-- Explicit syllabus units per class + subject, so student "completion" is
-- measured against a published unit list instead of counting uploaded files.
-- A study material may be linked to one unit via study_materials.unit_id.
-- Units without resources are deliberately visible (incomplete), never
-- collapsed into a fake percentage.

CREATE TABLE IF NOT EXISTS public.syllabus_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_code TEXT NOT NULL,
  unit_no INTEGER NOT NULL CHECK (unit_no > 0),
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT syllabus_units_unique UNIQUE (class_id, subject_code, unit_no)
);

CREATE INDEX IF NOT EXISTS idx_syllabus_units_lookup
  ON public.syllabus_units (class_id, subject_code);

ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS unit_id UUID
  REFERENCES public.syllabus_units(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_study_materials_unit
  ON public.study_materials (unit_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.syllabus_units
  TO gate_app, admin, authenticated;
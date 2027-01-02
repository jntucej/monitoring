-- Migration: 20290116000001_syllabus_units.down.sql
BEGIN;

DROP INDEX IF EXISTS idx_study_materials_unit;
ALTER TABLE public.study_materials DROP COLUMN IF EXISTS unit_id;
DROP INDEX IF EXISTS idx_syllabus_units_lookup;
DROP TABLE IF EXISTS public.syllabus_units;

COMMIT;
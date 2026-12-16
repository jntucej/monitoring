-- ============================================================================
-- Migration: 20271230000012_campus_contents.sql
-- Purpose: backing tables for /api/principal/contents and /api/hod/contents.
--   Both routes queried tables that never existed (campus_contents /
--   department_contents) and silently fell back to hardcoded mock rows on
--   failure. These tables make the routes real; empty lists are now honest.
-- Replay-safe/reversible: CREATE TABLE/INDEX IF NOT EXISTS + DO $$ guards.
-- Rollback: DROP TABLE department_contents, campus_contents.
-- ============================================================================
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'campus_contents') = 0 THEN
    CREATE TABLE IF NOT EXISTS public.campus_contents (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title       text NOT NULL,
      category    text NOT NULL DEFAULT 'Circulars',
      author_name text NOT NULL DEFAULT 'Institutional Admin',
      status      text NOT NULL DEFAULT 'Published'
                  CHECK (status IN ('Published','Active','Review','Archived','Draft')),
      priority    text NOT NULL DEFAULT 'Normal'
                  CHECK (priority IN ('Low','Normal','High','Urgent')),
      content     text NOT NULL DEFAULT '',
      created_at  timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_campus_contents_cat
      ON public.campus_contents (category, created_at DESC);
    ALTER TABLE public.campus_contents ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS campus_contents_gate_app ON public.campus_contents;
    CREATE POLICY campus_contents_gate_app ON public.campus_contents FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'department_contents') = 0 THEN
    CREATE TABLE IF NOT EXISTS public.department_contents (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title       text NOT NULL,
      category    text NOT NULL DEFAULT 'Academics',
      author_name text NOT NULL DEFAULT 'HOD',
      status      text NOT NULL DEFAULT 'Published'
                  CHECK (status IN ('Published','Active','Review','Archived','Draft')),
      priority    text NOT NULL DEFAULT 'Normal'
                  CHECK (priority IN ('Low','Normal','High','Urgent')),
      content     text NOT NULL DEFAULT '',
      created_at  timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_dept_contents_cat
      ON public.department_contents (category, created_at DESC);
    ALTER TABLE public.department_contents ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS department_contents_gate_app ON public.department_contents;
    CREATE POLICY department_contents_gate_app ON public.department_contents FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END $$;

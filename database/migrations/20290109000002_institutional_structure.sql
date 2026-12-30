-- Configurable institutional structure (departments, programs, branches, admission batches,
-- academic years, semesters, classes, sections)

-- The live academic config tables are keyed by `code` (no uuid `id`), but the
-- institutional-structure feature + its API joins on a uuid `id`. Add an
-- additive, unique `id` column (backfilled) so FKs/`REFERENCES …(id)` resolve
-- without disturbing the code-keyed canonical representation.
ALTER TABLE academic_years
  ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_years_id ON academic_years(id);
ALTER TABLE academic_programs
  ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_programs_id ON academic_programs(id);

-- Academic years (existing table academic_years already exists; extend it)
ALTER TABLE IF EXISTS academic_years
  ADD COLUMN IF NOT EXISTS code text,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active' CHECK (status IN ('active','inactive','future','archived')),
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS end_date date;

-- Academic semesters (existing); extend status/effective dates
ALTER TABLE IF EXISTS academic_semesters
  ADD COLUMN IF NOT EXISTS code text,
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active' CHECK (status IN ('active','inactive','future','archived')),
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS end_date date;

-- Departments already exist; ensure status/effective dates
ALTER TABLE IF EXISTS departments
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active' CHECK (status IN ('active','inactive','maintenance')),
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS end_date date;

-- Academic programs (existing)
ALTER TABLE IF EXISTS academic_programs
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active' CHECK (status IN ('active','inactive','discontinued')),
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS end_date date;

-- Admission batches
CREATE TABLE IF NOT EXISTS admission_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
  name text NOT NULL,
  code text NOT NULL,
  academic_year_id uuid REFERENCES academic_years(id) ON DELETE SET NULL,
  start_date date,
  end_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','closed')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admission_batches_tenant ON admission_batches(tenant_id);
CREATE INDEX IF NOT EXISTS idx_admission_batches_code ON admission_batches(code);

-- Program-branch mapping (department + program + batch)
CREATE TABLE IF NOT EXISTS program_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
  program_id uuid REFERENCES academic_programs(id) ON DELETE CASCADE,
  department_id text REFERENCES departments(code) ON DELETE SET NULL,
  branch_code text NOT NULL,
  branch_name text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (program_id, department_id, branch_code)
);

CREATE INDEX IF NOT EXISTS idx_program_branches_tenant ON program_branches(tenant_id);

-- Classes extend department_id (text ref to departments.code) — ensure index
CREATE INDEX IF NOT EXISTS idx_classes_department_id ON classes(department_id);
CREATE INDEX IF NOT EXISTS idx_classes_year_section ON classes(year, section);

-- Section configuration (existing class_sections); extend
ALTER TABLE IF EXISTS class_sections
  ADD COLUMN IF NOT EXISTS status text DEFAULT 'active' CHECK (status IN ('active','inactive')),
  ADD COLUMN IF NOT EXISTS academic_year_id uuid REFERENCES academic_years(id) ON DELETE SET NULL;


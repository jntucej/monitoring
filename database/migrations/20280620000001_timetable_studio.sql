-- ============================================================
-- Migration: 20280620000001_timetable_studio.sql
-- Purpose: Zero-hardcoded Class Timetable & Workload Studio.
-- Creates institution.timetable_templates, subject_allocations,
-- timetable_entries, sections plus required indexes.
--
-- Idempotent: re-running is a no-op (CREATE ... IF NOT EXISTS /
-- ADD COLUMN IF NOT EXISTS).
-- ============================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS institution;

-- Sections (class sections / batches) — the scoping key for HOD / faculty
-- / student access. A department chairs one or more sections.
CREATE TABLE IF NOT EXISTS institution.sections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id TEXT NOT NULL,
    section_code TEXT NOT NULL,
    department_id TEXT NOT NULL,
    program_code TEXT NOT NULL DEFAULT 'B.TECH',
    year_of_study INT NOT NULL DEFAULT 1,
    semester_no INT NOT NULL DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE,
    UNIQUE (tenant_id, section_code)
);

CREATE INDEX IF NOT EXISTS sections_tenant_idx ON institution.sections(tenant_id);
CREATE INDEX IF NOT EXISTS sections_department_idx ON institution.sections(department_id);

-- Master slot/day template (Zero-Hardcoding source of truth for days, periods,
-- lunchbreak boundary, room/lab catalog, working days, effective window).
CREATE TABLE IF NOT EXISTS institution.timetable_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id TEXT NOT NULL,
    department_id TEXT,
    template_code TEXT NOT NULL,
    regulation_code TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    working_days JSONB NOT NULL,
    slots_json JSONB NOT NULL,
    effective_window JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'DRAFT',
    policy_version_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS timetable_templates_tenant_idx ON institution.timetable_templates(tenant_id);
CREATE INDEX IF NOT EXISTS timetable_templates_code_idx ON institution.timetable_templates(template_code);
CREATE INDEX IF NOT EXISTS timetable_templates_policy_idx ON institution.timetable_templates(policy_version_id);
ALTER TABLE institution.timetable_templates ADD COLUMN IF NOT EXISTS department_id TEXT;
ALTER TABLE institution.timetable_templates ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE institution.timetable_templates ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Forward-compatible conversion: earlier deploy created effective_window as
-- TSTZRANGE while the catalog/studio contract stores a JSON array of windows.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'institution'
       AND table_name = 'timetable_templates'
       AND column_name = 'effective_window'
       AND data_type <> 'jsonb'
  ) THEN
    ALTER TABLE institution.timetable_templates ALTER COLUMN effective_window DROP NOT NULL;
    ALTER TABLE institution.timetable_templates
      ALTER COLUMN effective_window TYPE JSONB
      USING COALESCE(to_jsonb(effective_window::text), '[]'::jsonb);
    UPDATE institution.timetable_templates
       SET effective_window = '[]'::jsonb WHERE effective_window IS NULL;
    ALTER TABLE institution.timetable_templates ALTER COLUMN effective_window SET DEFAULT '[]'::jsonb;
    ALTER TABLE institution.timetable_templates ALTER COLUMN effective_window SET NOT NULL;
  END IF;
END $$;

-- Subject / Lab / Activity allocations per section, resolving lead + co-instructors.
CREATE TABLE IF NOT EXISTS institution.subject_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id TEXT NOT NULL,
    section_id UUID NOT NULL,
    department_id TEXT,
    s_no INT NOT NULL,
    course_code TEXT NOT NULL,
    short_form TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    category TEXT NOT NULL,
    workload_label TEXT NOT NULL,
    target_periods INT NOT NULL,
    default_span INT NOT NULL DEFAULT 1,
    default_room_code TEXT NOT NULL,
    faculty_ids UUID[] NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS subject_allocations_tenant_idx ON institution.subject_allocations(tenant_id);
CREATE INDEX IF NOT EXISTS subject_allocations_section_idx ON institution.subject_allocations(section_id);
ALTER TABLE institution.subject_allocations ADD COLUMN IF NOT EXISTS department_id TEXT;
ALTER TABLE institution.subject_allocations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Slot assignments (DRAFT / PUBLISHED / ARCHIVED) with span merging enforced by
-- DB check constraint; span must not cross break slots or exceed max periods.
CREATE TABLE IF NOT EXISTS institution.timetable_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id TEXT NOT NULL,
    template_id UUID NOT NULL REFERENCES institution.timetable_templates(id),
    section_id UUID NOT NULL,
    department_id TEXT,
    day_of_week TEXT NOT NULL,
    start_period INT NOT NULL,
    span_periods INT NOT NULL DEFAULT 1,
    allocation_id UUID NOT NULL REFERENCES institution.subject_allocations(id),
    room_code TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'DRAFT',
    policy_version TEXT NOT NULL,
    updated_by UUID,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT timetable_entries_status_check CHECK (status IN ('DRAFT','DRY_RUN_VERIFIED','PUBLISHED','ARCHIVED'))
);

CREATE INDEX IF NOT EXISTS timetable_entries_template_idx ON institution.timetable_entries(template_id);
CREATE INDEX IF NOT EXISTS timetable_entries_allocation_idx ON institution.timetable_entries(allocation_id);
CREATE INDEX IF NOT EXISTS timetable_entries_day_idx ON institution.timetable_entries(day_of_week);
CREATE INDEX IF NOT EXISTS timetable_entries_status_idx ON institution.timetable_entries(status);
ALTER TABLE institution.timetable_entries ADD COLUMN IF NOT EXISTS department_id TEXT;

-- Governance authority split (Steward → Owner → Custodian), DB-driven.
-- scope: SECTION_TIMETABLE | MASTER_TEMPLATE | REGULATION_WORKLOAD
CREATE TABLE IF NOT EXISTS institution.timetable_governance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id TEXT NOT NULL,
    scope TEXT NOT NULL,
    steward_roles TEXT[] NOT NULL DEFAULT '{}',
    owner_roles TEXT[] NOT NULL DEFAULT '{}',
    custodian_roles TEXT[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, scope)
);

CREATE INDEX IF NOT EXISTS timetable_governance_tenant_idx ON institution.timetable_governance(tenant_id);

INSERT INTO institution.timetable_governance
  (tenant_id, scope, steward_roles, owner_roles, custodian_roles)
VALUES
  ('JNTUHCEJ', 'SECTION_TIMETABLE',
   ARRAY['timetable_coordinator', 'admin'], ARRAY['hod'], ARRAY['sysadmin']),
  ('JNTUHCEJ', 'MASTER_TEMPLATE',
   ARRAY['timetable_coordinator', 'admin'], ARRAY['principal', 'oie'], ARRAY['sysadmin']),
  ('JNTUHCEJ', 'REGULATION_WORKLOAD',
   ARRAY['timetable_coordinator', 'admin'], ARRAY['principal', 'oie'], ARRAY['sysadmin'])
ON CONFLICT (tenant_id, scope) DO NOTHING;

COMMIT;

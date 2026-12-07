-- database/migrations/20271207000002_course_registration_sections.sql
-- Course-registration auto-mapping: add the MISSING section/cohort + enrollment
-- model that the existing course_registration_engine (20270131000057) does not
-- provide. Reuses the existing public.course_offerings table (adds a nullable
-- section_id FK) — does NOT fork it or duplicate the outbox / processed_events
-- / policy_versions that already exist in public (20270203000000 / 20270131000056).
--
-- What already exists (reused, not recreated):
--   public.course_offerings          (20270131000057) — capacity seat locks
--   public.student_course_registrations (20270131000057) — 1 student -> 1 course
--   public.processed_events          (idempotency)
--   public.domain_outbox             (atomic outbox, withOutboxTransaction)
--   public.policy_versions           (versioned credit/cohort rules)
--
-- What is ADDED here:
--   public.class_sections            cohort/section setup (configurable per
--                                    year + regulation + branch + sem + section)
--   public.section_memberships       1 student -> 1 class section (roster)
--   public.course_enrollments        1 student -> N course offerings (the
--                                    normalized enrollment the engine lacks)
--
-- Idempotent: every statement is IF NOT EXISTS / guarded.

BEGIN;

-- 1. Configurable class / cohort & section setup.
CREATE TABLE IF NOT EXISTS public.class_sections (
  section_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  institution_id    UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  academic_year     VARCHAR(16) NOT NULL,            -- '2026-27'
  regulation_code   VARCHAR(24) NOT NULL,            -- 'JJR23' / 'JJR27'
  program_code      VARCHAR(24) NOT NULL,            -- 'B_TECH'
  branch_code       VARCHAR(24) NOT NULL,            -- 'CSE' / 'ECE' / ...
  year_of_study     SMALLINT NOT NULL,               -- 1..4
  semester_no       SMALLINT NOT NULL,               -- 1..8
  section_name      VARCHAR(16) NOT NULL,            -- 'A' / 'B'
  home_room_code    VARCHAR(32),
  standard_strength INT NOT NULL DEFAULT 60,
  max_strength      INT NOT NULL DEFAULT 80,
  auto_split_on_overflow BOOLEAN NOT NULL DEFAULT TRUE,
  class_in_charge_id UUID,
  hod_id            UUID,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, institution_id, academic_year, branch_code, year_of_study, semester_no, section_name)
);

CREATE INDEX IF NOT EXISTS idx_class_sections_lookup
  ON public.class_sections (tenant_id, academic_year, regulation_code, branch_code, year_of_study, semester_no);

-- 2. Link offerings to a section (nullable: theory/core may be sectionless).
ALTER TABLE public.course_offerings ADD COLUMN IF NOT EXISTS section_id UUID;
ALTER TABLE public.course_offerings DROP CONSTRAINT IF EXISTS course_offerings_section_fk;
ALTER TABLE public.course_offerings
  ADD CONSTRAINT course_offerings_section_fk
  FOREIGN KEY (section_id) REFERENCES public.class_sections(section_id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_course_offerings_section ON public.course_offerings (section_id);

-- 3. Auto-mapped section membership (1 student -> 1 class section per cohort).
CREATE TABLE IF NOT EXISTS public.section_memberships (
  membership_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  institution_id   UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  section_id       UUID NOT NULL REFERENCES public.class_sections(section_id) ON DELETE CASCADE,
  student_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  ht_no            VARCHAR(32) NOT NULL,
  registration_id  UUID,                              -- set after a registration row exists
  mapping_source   VARCHAR(32) NOT NULL DEFAULT 'AUTO_RULE', -- AUTO_RULE | HOD_OVERRIDE | MANUAL_SPLIT
  assigned_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_section_memberships_student ON public.section_memberships (student_id);

-- 4. Auto-mapped subject / lab / MOOC enrollments (1 student -> N offerings).
CREATE TABLE IF NOT EXISTS public.course_enrollments (
  enrollment_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  institution_id    UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  offering_id       UUID NOT NULL REFERENCES public.course_offerings(id) ON DELETE CASCADE,
  section_id        UUID REFERENCES public.class_sections(section_id) ON DELETE SET NULL,
  student_id        UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  ht_no             VARCHAR(32) NOT NULL,
  registration_id   UUID,
  submitted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cgpa_snapshot     NUMERIC(4,2),
  enrollment_status VARCHAR(24) NOT NULL DEFAULT 'ENROLLED', -- ENROLLED | WAITLISTED | DROPPED
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (offering_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_course_enrollments_offering ON public.course_enrollments (offering_id);
CREATE INDEX IF NOT EXISTS idx_course_enrollments_student ON public.course_enrollments (student_id);

COMMIT;

-- database/migrations/20270131000057_course_registration_engine.sql
-- Autonomous Course Registration Engine: versioned rules, course offerings,
-- student registrations, capacity seat locks, and prerequisite graphs.

CREATE TABLE IF NOT EXISTS public.course_offerings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
    regulation_id VARCHAR(64) NOT NULL,
    program_code VARCHAR(32) NOT NULL,
    semester_no INT NOT NULL,
    course_code VARCHAR(64) NOT NULL,
    course_name VARCHAR(255) NOT NULL,
    credits INT NOT NULL DEFAULT 3,
    category VARCHAR(32) NOT NULL DEFAULT 'CORE', -- CORE, PE, OE, MANDATORY
    max_capacity INT NOT NULL DEFAULT 60,
    current_enrolled INT NOT NULL DEFAULT 0,
    min_enrollment INT NOT NULL DEFAULT 15,
    status VARCHAR(32) NOT NULL DEFAULT 'OFFERED', -- OFFERED, UNOFFERED, CANCELLED
    department_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (regulation_id, program_code, semester_no, course_code)
);

CREATE TABLE IF NOT EXISTS public.course_prerequisites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_code VARCHAR(64) NOT NULL,
    prerequisite_course_code VARCHAR(64) NOT NULL,
    UNIQUE (course_code, prerequisite_course_code)
);

CREATE TABLE IF NOT EXISTS public.student_course_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    regulation_id VARCHAR(64) NOT NULL,
    semester_no INT NOT NULL,
    course_offering_id UUID NOT NULL REFERENCES public.course_offerings(id) ON DELETE CASCADE,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT', -- DRAFT, PENDING_ADVISOR, PENDING_HOD, APPROVED, DROPPED, REJECTED
    is_additional_credit BOOLEAN NOT NULL DEFAULT FALSE,
    advisor_approved_at TIMESTAMPTZ,
    hod_approved_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cgpa_at_registration NUMERIC(4,2),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (student_id, course_offering_id)
);

CREATE INDEX IF NOT EXISTS idx_student_registrations_status ON public.student_course_registrations (student_id, status);
CREATE INDEX IF NOT EXISTS idx_course_offerings_lookup ON public.course_offerings (regulation_id, program_code, semester_no, status);

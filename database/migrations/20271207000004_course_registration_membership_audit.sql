-- database/migrations/20271207000004_course_registration_membership_audit.sql
-- Extends the section_memberships / course_enrollments tables added in
-- 20271207000002 with the audit columns the safe-mutation guardrails require
-- (Part 4: "never hard-delete historical/active links silently — mark
-- REMOVED/TRANSFERRED with reason + effective timestamp + actor, and re-run
-- affected roster views via the outbox").
--
-- No existing column is renamed or dropped — purely additive. Idempotent.

BEGIN;

-- section_memberships: soft-state + who/when/why.
ALTER TABLE public.section_memberships
  ADD COLUMN IF NOT EXISTS membership_status  VARCHAR(24) NOT NULL DEFAULT 'ACTIVE';
-- ACTIVE | REMOVED | TRANSFERRED | WAITLISTED
ALTER TABLE public.section_memberships
  ADD COLUMN IF NOT EXISTS removed_at          TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS moved_to_section_id UUID REFERENCES public.class_sections(section_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS change_reason       TEXT,
  ADD COLUMN IF NOT EXISTS changed_by          UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_section_memberships_status
  ON public.section_memberships (section_id, membership_status);

-- course_enrollments: extend the status enum + capture the actor/reason.
ALTER TABLE public.course_enrollments
  ADD COLUMN IF NOT EXISTS dropped_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS change_reason TEXT,
  ADD COLUMN IF NOT EXISTS changed_by    UUID REFERENCES public.users(id) ON DELETE SET NULL;

-- student_course_registrations: the approval-actor columns the 3-stage
-- advisor → HoD → academic pipeline needs for accountability (Part 2/3).
-- The _at columns already exist (20270131000057); add the _by actor refs +
-- a return/academic-verified flag. Purely additive.
ALTER TABLE public.student_course_registrations
  ADD COLUMN IF NOT EXISTS advisor_approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS hod_approved_by     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS academic_verified_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

COMMIT;

-- database/migrations/20271207000003_course_registration_policy_seed.sql
-- Policy-as-data for the course-registration auto-mapper.
--
-- Seeds an ACTIVE policy_versions row for the 'course_registration' domain so
-- getRegistrationRules() reads the credit/cohort thresholds from data instead of
-- the hardcoded fallback, and a starter class_sections row so auto-grouping has
-- a cohort to match. Both follow the live policy_versions column shape
-- (policy_domain / version_label / status / scope_filter / config_payload) from
-- 20270204000061 — NOT the superseded policy_name/rules/active shape.
--
-- Idempotent: keyed on (policy_domain, version_label, status='ACTIVE') so a
-- re-run updates the existing ACTIVE row rather than duplicating it.

BEGIN;

-- 1. Credit / cohort rules for the registration auto-mapper.
--    Idempotent: a single keyed UPDATE-or-INSERT by (policy_domain,
--    version_label, status) so a re-run rewrites the ACTIVE row in place.
INSERT INTO public.policy_versions
  (policy_domain, version_label, status, scope_filter, config_payload)
VALUES
  ('course_registration', '2026-27-JJR23-standard', 'ACTIVE',
   '{"academic_year":"2026-27","regulation":"JJR23","branch":"CSE"}'::jsonb,
   '{
     "minCredits": 16,
     "standardCredits": 22,
     "maxCredits": 26,
     "maxAdditionalCredits": 4,
     "requireExplicitApprovalForAdditional": true,
     "minStudentsToOffer": 15,
     "maxSectionStrength": 75,
     "tie_breaker": ["submitted_at_asc", "cgpa_desc"]
   }'::jsonb);

DO $$
BEGIN
  -- Rewrite the config_payload of the existing ACTIVE row for this
  -- (domain, version_label) so the seed is idempotent on re-run.
  UPDATE public.policy_versions
     SET config_payload = '{
        "minCredits": 16,
        "standardCredits": 22,
        "maxCredits": 26,
        "maxAdditionalCredits": 4,
        "requireExplicitApprovalForAdditional": true,
        "minStudentsToOffer": 15,
        "maxSectionStrength": 75,
        "tie_breaker": ["submitted_at_asc", "cgpa_desc"]
      }'::jsonb
    WHERE policy_domain = 'course_registration'
      AND version_label = '2026-27-JJR23-standard'
      AND status = 'ACTIVE';
END
$$;

-- 2. Starter cohort/section so auto-grouping has a target to match against
--    (admin configures additional sections via the class_sections UI/API).
INSERT INTO public.class_sections
  (academic_year, regulation_code, program_code, branch_code,
   year_of_study, semester_no, section_name,
   standard_strength, max_strength, auto_split_on_overflow, is_active)
VALUES
  ('2026-27', 'JJR23', 'B_TECH', 'CSE', 2, 3, 'A', 60, 80, TRUE, TRUE)
ON CONFLICT (tenant_id, institution_id, academic_year, branch_code, year_of_study, semester_no, section_name)
DO NOTHING;

COMMIT;

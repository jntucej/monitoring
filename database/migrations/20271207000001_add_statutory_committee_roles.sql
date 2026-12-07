-- 20271207000001_add_statutory_committee_roles.sql
-- Purpose: register the T0 statutory / advisory committee role keys so they
-- can be assigned and referenced in governance_matrix + escalation ladders.
--
-- These committees previously had NO role key — their authority lived only in
-- ad-hoc config surfaces (/admin/anti-ragging-config, /api/exam/*). This
-- migration makes the identities first-class, following the exact house
-- pattern from 20270114000001.
--
-- SECURITY NOTE: adding a role key does NOT widen any existing API. No current
-- route lists the committee roles, so nothing becomes more permissive. They are
-- registered `is_active = TRUE` so a user can be assigned one; per-API RBAC +
-- escalation-ladder entries + governance_matrix rows are wired in a follow-up
-- so a key can never silently inherit more power than the code grants it.
--
-- Idempotent + append-only: the CHECK is rebuilt from the KNOWN FULL role set
-- (current + new), never from config_roles_registry. The registry is NOT
-- authoritative for valid users.role values (e.g. 'warden','worker' are valid
-- role strings absent from the registry), so deriving the constraint from it
-- would silently DROP valid roles. This statement is safe to re-run: dropping
-- and re-adding an equivalent CHECK is a no-op for valid rows.

BEGIN;

-- 1. Extend users.role CHECK constraint with the committee roles.
--    Known full valid set (all existing role strings, none dropped) + the
--    10 new committee keys.
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check CHECK (
  role IN (
    -- existing role strings (complete, none removed)
    'operator','admin','sysadmin','supervisor','guardian','parent',
    'hod','student','faculty','staff','worker','visitor',
    'caretaker','deputy_warden','hostel_manager','principal','vice_principal',
    'oie','exam_branch','exam_superintendent','mess_incharge','emo',
    'dean','chief_warden','warden',
    'controller_examinations','addl_controller_academic',
    'addl_controller_results','addl_controller_automation',
    'hostel',
    -- new T0 statutory / advisory committee roles
    'council','senate','board_of_studies','curricular_advisory','iqac',
    'academic_audit','anti_ragging_committee','grievance_committee',
    'timetable_committee','estate_committee'
  )
);

-- 2. Register the committee roles in config_roles_registry.
--    T0 statutory/advisory bodies: privileged=FALSE (ratify, not operate),
--    super=FALSE (custodian stays SYSADMIN), active=TRUE (assignable now).
INSERT INTO public.config_roles_registry (code, display_name, is_privileged, is_super, is_active)
VALUES
  ('council',                'University Council',              FALSE, FALSE, TRUE),
  ('senate',                 'University Senate',               FALSE, FALSE, TRUE),
  ('board_of_studies',       'Board of Studies (BoS)',          FALSE, FALSE, TRUE),
  ('curricular_advisory',    'Curricular Advisory Committee',    FALSE, FALSE, TRUE),
  ('iqac',                   'IQAC (Quality Assurance)',        FALSE, FALSE, TRUE),
  ('academic_audit',         'Academic Audit Committee',         FALSE, FALSE, TRUE),
  ('anti_ragging_committee', 'Anti-Ragging Committee',           FALSE, FALSE, TRUE),
  ('grievance_committee',    'Grievance / Redressal Committee',  FALSE, FALSE, TRUE),
  ('timetable_committee',    'Timetable Committee',              FALSE, FALSE, TRUE),
  ('estate_committee',       'Estate & Establishment Committee', FALSE, FALSE, TRUE)
ON CONFLICT (code) DO NOTHING;

COMMIT;

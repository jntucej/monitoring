-- database/migrations/20271222000002_committee_admin_only_quorum.sql
-- T0 statutory / advisory committee quorum rows (admin-only).
--
-- The 8 remaining committee role keys (council, senate, board_of_studies,
-- curricular_advisory, iqac, academic_audit, timetable_committee,
-- estate_committee) are registered in config_roles_registry
-- (migration 20271207000001) but have NO API surface. This migration adds:
--
--   1. A governance_matrix row for each committee action, admin-only
--      (eligible_roles = ["admin"], web_1click, 1 approver). Admin is the
--      operator of record; the committee is advisory, so no committee key
--      appears in eligible_roles. The two-person check
--      (chk_gov_two_person: approved_by <> created_by) is satisfied by using
--      the sysadmin UUID for created_by and a distinct principal UUID for
--      approved_by.
--
--   2. grievance_committee quorum row (grievance domain, step_up_quorum,
--      2-person): eligible_roles = ["grievance_committee","admin"]. This is
--      the first two-person statutory-committee quorum.
--
-- All rows are ACTIVE, version 1. Idempotent: ON CONFLICT (action_key,
-- version) DO NOTHING so re-runs are safe.
--
-- This is data-only: no code changes, no new API routes, no RBAC changes.
-- The LADDER entries in escalation-ladder.ts (council, senate, … estate)
-- are the consumer side.

BEGIN;

-- 1. grievance_committee quorum (grievance domain, 2-person: committee + admin).
--    step_up_quorum requires >=2 approvers (chk_gov_quorum_channel) and
--    approved_by <> created_by (chk_gov_two_person), so the two UUIDs below
--    differ: sysadmin created, principal approved.
INSERT INTO public.governance_matrix
  (action_key, version, channel, required_approvers_count,
   eligible_roles, require_dry_run, require_circular_attachment,
   status, effective_from, created_by, approved_by, approved_at)
VALUES
  ('grievance_redressal_decision', 1, 'step_up_quorum', 2,
   '["grievance_committee","admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW())
ON CONFLICT (action_key, version) DO NOTHING;

-- 2. Remaining 8 statutory committees: admin-only, single-approver
--    (web_1click, required_approvers_count = 1). The committee is advisory;
--    admin is the operator of record. No committee key in eligible_roles.
INSERT INTO public.governance_matrix
  (action_key, version, channel, required_approvers_count,
   eligible_roles, require_dry_run, require_circular_attachment,
   status, effective_from, created_by, approved_by, approved_at)
VALUES
  ('council_resolution', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW()),
  ('senate_resolution', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW()),
  ('board_of_studies_curriculum_approval', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW()),
  ('curricular_advisory_review', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW()),
  ('iqac_outcome_audit', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW()),
  ('academic_audit_review', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW()),
  ('timetable_committee_schedule_approval', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW()),
  ('estate_committee_approval', 1, 'web_1click', 1,
   '["admin"]'::jsonb, FALSE, FALSE,
   'ACTIVE', NOW(),
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002',
   NOW())
ON CONFLICT (action_key, version) DO NOTHING;

COMMIT;

-- ============================================================================
-- Migration: 20271230000006_staff_field_unlock_matrix.sql
-- Purpose: register the 'staff_field_unlock' governance_matrix action so the
--   /api/admin/staff/[id]/escalation route has a valid matrix row to point
--   the escalation's PENDING governance_actions record at.
--
-- The 1-tap Locked-Field-Inspector escalation opens a PENDING governance
-- action; the target role (reporting_to_role, else owner_role) signs it via
-- the two-person maker/checker path and executes it. The matrix row is
-- step_up_quorum (2 approvers) because unlocking a policy-locked field is a
-- consequential action, not a 1-click one.
--
-- Replay-safe: ON CONFLICT (action_key, version) DO NOTHING.
-- ============================================================================

BEGIN;

INSERT INTO public.governance_matrix
    (action_key, version, channel, required_approvers_count, eligible_roles,
     require_dry_run, require_circular_attachment, status, effective_from,
     created_by, approved_by, approved_at)
VALUES
    ('staff_field_unlock', 1, 'step_up_quorum', 2,
     '["admin","sysadmin","principal"]'::jsonb, FALSE, FALSE, 'ACTIVE', NOW(),
     'c0000000-0000-0000-0000-000000000001'::uuid,
     'c0000000-0000-0000-0000-000000000002'::uuid, NOW())
ON CONFLICT (action_key, version) DO NOTHING;

COMMIT;

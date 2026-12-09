-- ============================================================================
-- Migration: 20270206000002_universal_governance_actions
-- Purpose: Register the UNIVERSAL kernel's governance_matrix actions so the
--   Circular & Approval Agent (POST /api/agent/circular-workflow) can resolve
--   authority for EVERY role (not just admin). Adds:
--
--     1. 1-Click Topology (SYSADMIN-exclusive) — add_course / add_network /
--        rebuild_hierarchy. Scoped to sysadmin (web_1click, 1 approver). The
--        topology/execute endpoint already fires the immutable audit alert to
--        the principal; the matrix makes it visible to the universal agent.
--     2. High-risk two-person quorum actions (step_up_quorum, 2 approvers):
--        debarred status, regulation publish, attendance/detention thresholds,
--        active_condonation_fee slabs, campus lockdown, break-glass, RBAC.
--     3. The Immutable Meta-Rule: governance_matrix + RBAC edits REQUIRE a
--        PRINCIPAL + SYSADMIN quorum pair (2 approvers, step_up).
--     4. Statutory grievance routing — anti-ragging / grievance go straight to
--        the proper channel (no staging bottleneck).
--
--   All rows are versioned (version = 1) and ACTIVE from NOW(). Idempotent:
--   ON CONFLICT (action_key, version) DO NOTHING so re-runs are safe.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_sysadmin UUID;
BEGIN
  SELECT id INTO v_sysadmin FROM public.users WHERE role = 'sysadmin' LIMIT 1;
  IF v_sysadmin IS NULL THEN
    -- The 20270205000063 seed guarantees a non-sysadmin user; use it as the
    -- canonical creator when no sysadmin row is present.
    v_sysadmin := 'c0000000-0000-0000-0000-000000000001'::uuid;
  END IF;
END $$;

INSERT INTO public.governance_matrix
    (action_key, version, channel, required_approvers_count, eligible_roles,
     require_dry_run, require_circular_attachment, status, effective_from,
     created_by, approved_by, approved_at)
VALUES
  -- ── 1-Click Topology (SYSADMIN-exclusive; audit alert to principal) ──
  ('topology_add_course',        1, 'web_1click', 1, '["sysadmin"]'::jsonb, FALSE, FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('topology_add_network',       1, 'web_1click', 1, '["sysadmin"]'::jsonb, FALSE, FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('topology_rebuild_hierarchy', 1, 'web_1click', 1, '["sysadmin"]'::jsonb, FALSE, FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),

  -- ── High-risk two-person quorum (step_up, 2 approvers) ─────────────
  ('edit_debarred_status',       1, 'step_up_quorum', 2, '["principal","admin"]'::jsonb, TRUE,  TRUE,  'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('publish_regulation',         1, 'step_up_quorum', 2, '["principal","admin"]'::jsonb, TRUE,  TRUE,  'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('edit_attendance_threshold',   1, 'step_up_quorum', 2, '["principal","admin","oie"]'::jsonb, TRUE, FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('edit_condonation_fee_slab',   1, 'step_up_quorum', 2, '["principal","admin"]'::jsonb, TRUE,  FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('campus_lockdown',            1, 'step_up_quorum', 2, '["principal","admin","chief_warden"]'::jsonb, TRUE, FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('break_glass_override',       1, 'step_up_quorum', 2, '["principal","admin","sysadmin"]'::jsonb, TRUE,  TRUE,  'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),

  -- ── Immutable Meta-Rule: governance_matrix + RBAC edits need P+SYS ─
  ('edit_governance_matrix',     1, 'step_up_quorum', 2, '["principal","sysadmin"]'::jsonb, TRUE, FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('modify_rbac',                1, 'step_up_quorum', 2, '["principal","sysadmin"]'::jsonb, TRUE, FALSE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),

  -- ── Statutory grievance routing (direct channel, no staging) ────────
  ('route_anti_ragging',         1, 'web_single',   1, '["principal","admin","grievance_officer"]'::jsonb, FALSE, TRUE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW()),
  ('route_statutory_grievance',  1, 'web_single',   1, '["principal","admin","grievance_officer"]'::jsonb, FALSE, TRUE, 'ACTIVE', NOW(), 'c0000000-0000-0000-0000-000000000001'::uuid, 'c0000000-0000-0000-0000-000000000002'::uuid, NOW())
ON CONFLICT (action_key, version) DO NOTHING;

COMMIT;

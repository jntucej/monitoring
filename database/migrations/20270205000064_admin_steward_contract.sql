-- ============================================================================
-- Migration: 20270205000064_admin_steward_contract
-- Purpose: Productionize the ADMIN (Office Data Steward) Dashboard, Leave
--   Delegation & timeout_hours Engine, and Circular/Challan Kernel.
--
--   CREATE:
--     1. routed_governance_tickets — tickets routed by ADMIN via QuorumGateModal
--        to Principal (Data Owner) or Sysadmin (Custodian).
--
--   SEED (idempotent):
--     - form_schemas: admin_office_circular, admin_activate_delegate
--     - academic_policy_rules: JJR23 FEES (condonation/regular/late fee slabs)
--     - retention_policy_rules: casual_chat (30d hot / 1y R2)
-- ============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '60s';

BEGIN;

-- ── 1. routed_governance_tickets ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.routed_governance_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_key TEXT NOT NULL,
  action_label TEXT NOT NULL,
  required_owner TEXT NOT NULL,
  reason TEXT,
  routed_by UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'ROUTED'
    CHECK (status IN ('ROUTED', 'ACKNOWLEDGED', 'RESOLVED', 'REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_routed_gov_tickets_status
  ON public.routed_governance_tickets (status, created_at DESC);

ALTER TABLE public.routed_governance_tickets ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.routed_governance_tickets TO PUBLIC;

-- ── 2. form_schemas (ADMIN SchemaFormDrawer schemas) ─────────────────────
INSERT INTO public.form_schemas
  (form_key, name, workflow_code, bypass_staging, json_schema, ui_schema, created_by)
VALUES
  ('admin_office_circular', 'Issue Official Administrative / Fee Circular', NULL, FALSE,
   '{"type":"object","required":["scope","title","body"],"properties":{"scope":{"type":"string","enum":["All Students & Faculty (Tenant-Wide)","III & IV B.Tech Cohorts (JJR23 Exam Fee)","Telangana ePASS Scholarship Applicants"]},"title":{"type":"string","minLength":3,"maxLength":200},"body":{"type":"string","minLength":10,"maxLength":5000},"cancel_stale_drafts":{"type":"boolean"}}}',
   '{"order":["scope","title","body","cancel_stale_drafts"],"widgets":{"scope":"select","title":"text","body":"textarea","cancel_stale_drafts":"boolean"},"help":{"body":"Include exact slab deadlines, SBI Collect instructions, and counter timings."}}'::jsonb,
   'sysadmin'),
  ('admin_activate_delegate', 'Activate Nominated Leave Delegate', NULL, FALSE,
   '{"type":"object","required":["nomination_label","expires_at","audit_note"],"properties":{"nomination_label":{"type":"string","minLength":2},"expires_at":{"type":"string","pattern":"^\\d{4}-\\d{2}-\\d{2}$"},"audit_note":{"type":"string","minLength":3,"maxLength":200}}}',
   '{"order":["nomination_label","expires_at","audit_note"],"widgets":{"nomination_label":"text","expires_at":"date","audit_note":"text"},"help":{"expires_at":"Mandatory auto-expiry date so SLA deadline_watches reroute seamlessly."}}'::jsonb,
   'sysadmin')
ON CONFLICT (form_key) DO NOTHING;

-- ── 3. academic_policy_rules (JJR23 FEES slab) ───────────────────────────
INSERT INTO public.academic_policy_rules
  (regulation_code, policy_category, sub_category, rule_expression)
VALUES
  ('JJR23', 'FEES', 'EXAM_AND_CONDONATION',
   '{"active_condonation_fee_inr":1500,"regular_exam_fee_inr":1850,"late_fee_slab_inr":500,"safe_attendance_min":75,"condonation_attendance_min":65}'::jsonb)
ON CONFLICT (regulation_code, policy_category, sub_category) DO NOTHING;

-- ── 4. retention_policy_rules (casual_chat 30d hot / 1y cold R2) ─────────
DO $$
DECLARE
  v_user1 UUID := 'c0000000-0000-0000-0000-000000000001'::uuid;
  v_user2 UUID := 'c0000000-0000-0000-0000-0000-000000000002'::uuid;
BEGIN
  INSERT INTO public.retention_policy_rules
    (policy_key, version, artifact_type, hot_db_ttl_days, cold_r2_ttl_years,
     trigger_event, scope_filter, effective_from, status, created_by, approved_by, approved_at)
  VALUES
    ('admin_casual_chat', 1, 'casual_chat', 30, 1, 'scheduled_cron',
     '{"scope":"tenant_wide"}'::jsonb, NOW() - INTERVAL '30 days',
     'ACTIVE', v_user1, v_user2, NOW())
  ON CONFLICT (policy_key, version, artifact_type) DO NOTHING;
END
$$;

COMMIT;

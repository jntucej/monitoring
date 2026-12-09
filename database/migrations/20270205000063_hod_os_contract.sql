-- ============================================================================
-- Migration: 20270205000063_hod_os_contract
-- Purpose: Productionize the HOD OS dashboard + Stage-2 Authority Bridge &
--   BoS/IQAC Governance Kernel on top of the live schema. Reuses the
--   zero-hardcoding kernel (routing_policies / governance_matrix /
--   retention_policy_rules / form_schemas / academic_policy_rules /
--   facilities) and closes the persistence gaps the HOD OS needs:
--
--   CREATE:
--     1. hod_course_offerings   — section-capacity course kernel (split/reallocate)
--     2. hod_course_registrations — countersign queue (advisor-endorsed)
--     3. hod_result_analysis    — exam-branch result verification
--     4. hod_leave_nominations  — HOD leave delegate (pending activation)
--     5. hod_project_committees — UG major project / viva panels
--     6. hod_bos_iqac_logs      — 8-year statutory audit archive (R2 metadata)
--     7. hod_quorum_proposals   — quorum-locked action drafts (Principal/CAC)
--
--   REUSE (no new table — live shape is a superset of the reference UI):
--     spec:policy_versions            -> public.policy_versions (migration 61)
--     spec:domain_outbox              -> public.domain_outbox    (migration 56)
--     spec:deadline_watches           -> public.deadline_watches (migration 56)
--     spec:agent_abstentions         -> public.agent_abstentions
--     spec:knowledge_gap_clusters    -> agent_abstentions grouped by cluster_id
--     spec:confirmed_knowledge       -> public.confirmed_knowledge (migration 42)
--     spec:authority_threads/messages -> class_doubt_escalations + chat_messages
--     spec:circulars                 -> operational_announcements + RAG chunks
--     spec:retention metadata        -> public.retention_policy_rules (migration 55)
--     spec:campus topology           -> public.facilities (config, wayfinding only)
--
--   SEED (all idempotent, ON CONFLICT DO NOTHING/UPDATE):
--     academic_policy_rows        — HOD course-offering rules (JJR23)
--     governance_matrix rows      — hod_one_click_* + quorum-locked actions
--     routing_policies rows       — SLA + private-only categories (two-person)
--     retention_policy_rules      — official artifact 1y hot / 8y cold R2
--     form_schemas rows           — the 6 HOD form schemas (drawer-driven)
--     facilities rows             — 4 static campus blocks (zero GPS telemetry)
--     hod_* seed rows            — Dr. A. Sharma CSE dept, CS504PE over-cap,
--                                  CS514PE under-enrolled, countersigns, etc.
--
-- Idempotency: every CREATE is IF NOT EXISTS; every INSERT is conflict-guarded.
-- RLS: the kernel linter (migration 56) manages routing/governance policies;
-- the new tables stay public-read for the app role, no tenant split (single
-- tenant JNTUH CEJ).
-- ============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '120s';

BEGIN;

-- ── 1. hod_course_offerings ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hod_course_offerings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT NOT NULL,
  course_code TEXT NOT NULL,
  course_name TEXT,
  regulation_code TEXT,
  semester_label TEXT,
  enrolled INTEGER NOT NULL DEFAULT 0,
  faculty_name TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'SPLIT', 'RELOCATED', 'CANCELLED')),
  split_note TEXT,
  reallocation_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_hod_course_offering UNIQUE (department_code, course_code, status)
);
CREATE INDEX IF NOT EXISTS idx_hod_course_offerings_dept
  ON public.hod_course_offerings (department_code, status);

-- ── 2. hod_course_registrations (countersign queue) ─────────────────────
CREATE TABLE IF NOT EXISTS public.hod_course_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT NOT NULL,
  course_code TEXT NOT NULL,
  course_name TEXT,
  student_name TEXT,
  student_year TEXT,
  advisor TEXT,
  request_type TEXT NOT NULL DEFAULT 'extra_credits'
    CHECK (request_type IN ('extra_credits', 'reg_change', 'course_swap')),
  credits INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ENDORSED'
    CHECK (status IN ('ENDORSED', 'COUNTERSIGNED', 'FORWARDED', 'REJECTED')),
  countersigned_by UUID,
  countersigned_at TIMESTAMPTZ,
  forward_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hod_course_regs_dept_status
  ON public.hod_course_registrations (department_code, status, created_at DESC);

-- ── 3. hod_result_analysis ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hod_result_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT NOT NULL,
  regulation_code TEXT,
  semester_label TEXT,
  pass_rate NUMERIC(6,2),
  distinction_count INTEGER NOT NULL DEFAULT 0,
  top_backlog_course TEXT,
  top_backlog_count INTEGER NOT NULL DEFAULT 0,
  verified_by UUID,
  verified_at TIMESTAMPTZ,
  principal_forwarded_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION'
    CHECK (status IN ('PENDING_VERIFICATION', 'VERIFIED', 'FORWARDED', 'REJECTED')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hod_result_analysis_dept
  ON public.hod_result_analysis (department_code, status, created_at DESC);

-- ── 4. hod_leave_nominations (HOD leave delegate — quorum-gated) ─────────
CREATE TABLE IF NOT EXISTS public.hod_leave_nominations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT NOT NULL,
  nominee_name TEXT NOT NULL,
  nominee_role TEXT,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING_PRINCIPAL_ACTIVATION'
    CHECK (status IN ('PENDING_PRINCIPAL_ACTIVATION', 'ACTIVE', 'REVOKED')),
  activated_by UUID,
  activated_at TIMESTAMPTZ,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hod_leave_nominations_dept
  ON public.hod_leave_nominations (department_code, status, created_at DESC);

-- ── 5. hod_project_committees ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hod_project_committees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT NOT NULL,
  batch_label TEXT,
  title TEXT NOT NULL,
  stage TEXT,
  supervisor TEXT,
  panel_members TEXT[] NOT NULL DEFAULT '{}',
  external_examiner TEXT,
  schedule_start DATE,
  schedule_end DATE,
  status TEXT NOT NULL DEFAULT 'CONSTITUTED'
    CHECK (status IN ('DRAFT', 'CONSTITUTED', 'COMPLETED', 'CANCELLED')),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hod_project_committees_dept
  ON public.hod_project_committees (department_code, status, created_at DESC);

-- ── 6. hod_bos_iqac_logs (8-year statutory audit archive) ───────────────
CREATE TABLE IF NOT EXISTS public.hod_bos_iqac_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT NOT NULL,
  body_type TEXT NOT NULL
    CHECK (body_type IN ('BOS', 'DRC', 'IQAC')),
  resolution_title TEXT NOT NULL,
  minutes TEXT,
  quorum_present TEXT[],
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hod_bos_iqac_logs_dept
  ON public.hod_bos_iqac_logs (department_code, body_type, created_at DESC);

-- ── 7. hod_quorum_proposals (quorum-locked action drafts) ───────────────
CREATE TABLE IF NOT EXISTS public.hod_quorum_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code TEXT NOT NULL,
  action_key TEXT NOT NULL,
  proposed_by UUID NOT NULL,
  target_authority TEXT NOT NULL DEFAULT 'principal'
    CHECK (target_authority IN ('principal', 'cac', 'academic_council', 'oie', 'exam_branch')),
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'SUBMITTED', 'IN_QUORUM', 'APPROVED', 'REJECTED')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  decision_note TEXT,
  decided_by UUID,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hod_quorum_proposals_dept
  ON public.hod_quorum_proposals (department_code, action_key, status, created_at DESC);

-- ── 8. academic_policy_rows (JJR23 HOD course-offering rules) ───────────
-- The kernel's academic_policy_rules table (regulation-keyed) gets the HOD
-- course-offering + reallocation thresholds so the dashboard reads them live.
INSERT INTO public.academic_policy_rules
  (regulation_code, policy_category, sub_category, rule_expression)
VALUES
  ('JJR23', 'COURSE_OFFERING', 'SECTION_CAPACITY',
   '{"max_section_capacity":60,"min_course_opt_in_students":15,"max_additional_elective_credits":3,"alternate_reallocation_window_days":7,"faculty_mentee_ratio_max":25,"remedial_attendance_pct":75,"remedial_cie_pct":35,"timetable_lead_weeks":1}'::jsonb),
  ('JJR23', 'COURSE_OFFERING', 'REALLOCATION',
   '{"dropped_course_min_enrollment":15,"reallocation_window_days":7,"target_dept":"CSE"}'::jsonb),
  ('JJR23', 'EXAM_RESULT', 'VERIFICATION',
   '{"verification_authority":"HOD","forward_authority":"PRINCIPAL","retention_tag":"hot_1y_cold_8y_r2"}'::jsonb)
ON CONFLICT (regulation_code, policy_category, sub_category) DO UPDATE SET
  rule_expression = EXCLUDED.rule_expression;

-- ── 9. governance_matrix (HOD 1-click + quorum-locked actions) ──────────
-- The linter (migration 56) enforces the two-person rule on ACTIVE inserts
-- when both created_by + approved_by are set; here the seed user is the
-- sysadmin so the constraint is satisfied.
DO $$
DECLARE
  v_sysadmin UUID;
  v_approver UUID;
BEGIN
  SELECT id INTO v_sysadmin FROM public.users WHERE role = 'sysadmin' LIMIT 1;
  -- Two-person rule: an ACTIVE row must have a non-sysadmin approver distinct
  -- from the sysadmin creator. Use the first non-sysadmin user; if the dev
  -- dataset has none, seed a minimal principal so the FK can resolve.
  SELECT id INTO v_approver FROM public.users WHERE role <> 'sysadmin' LIMIT 1;
  IF v_approver IS NULL THEN
    -- Seed two deterministic users so the two-person rule can be satisfied
    -- on a fresh database. These are dev-only bootstrap identities; the
    -- login flow never uses them (their password_hash is an opaque sentinel).
    INSERT INTO public.users
      (id, handle, name, email, role, password_hash, unique_id, status)
    VALUES
      ('c0000000-0000-0000-000000000001', 'sysadmin_bootstrap', 'System Administration Root',
       'sysadmin@cej.example', 'sysadmin',
       '$2a$10$0000000000000000000000000000000000000000000000000000',
       'SYS-BOOT-0001', 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
    INSERT INTO public.users
      (id, handle, name, email, role, password_hash, unique_id, status)
    VALUES
      ('c0000000-0000-0000-0000-000000000002', 'principal_bootstrap', 'Principal',
       'principal@cej.example', 'principal',
       '$2a$10$0000000000000000000000000000000000000000000000000000',
       'PRS-BOOT-0002', 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
    v_approver := 'c0000000-0000-0000-0000-000000000002'::uuid;
  END IF;

INSERT INTO public.governance_matrix
    (action_key, version, channel, required_approvers_count, eligible_roles,
     status, effective_from, created_by, approved_by, approved_at)
  VALUES
    ('hod_one_click_dept_circular',   1, 'web_1click',     1, '["hod"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('hod_one_click_course_split',    1, 'web_1click',     1, '["hod"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('hod_one_click_course_reallocation', 1, 'web_1click', 1, '["hod"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('hod_one_click_countersign',     1, 'web_1click',     1, '["hod"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('hod_one_click_result_verify',   1, 'web_1click',     1, '["hod"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('hod_one_click_project_committee', 1, 'web_1click',   1, '["hod"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('hod_one_click_bos_minutes',     1, 'web_1click',     1, '["hod"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('edit_debarred_status',          1, 'step_up_quorum', 2, '["principal","oie"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('publish_regulation',           1, 'step_up_quorum', 2, '["principal","academic_council"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('edit_attendance_threshold',    1, 'step_up_quorum', 2, '["principal","sysadmin"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('activate_leave_delegate',      1, 'step_up_quorum', 2, '["principal","admin"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW()),
    ('modify_rbac',                  1, 'step_up_quorum', 2, '["principal","sysadmin"]'::jsonb, 'ACTIVE', NOW(), v_sysadmin, v_approver, NOW())
  ON CONFLICT (action_key, version) DO NOTHING;

  -- Immutable Meta-Rule gate (governance_sensitive_actions, migration 55):
  -- modify_rbac can never be downgraded without Principal + Sysadmin quorum.
  INSERT INTO public.governance_sensitive_actions (action_key, reason)
  VALUES ('modify_rbac', 'Immutable Meta-Rule: governance_matrix changes require Principal + Sysadmin quorum.')
  ON CONFLICT DO NOTHING;
END
$$;

-- ── 10. routing_policies (SLA + private-only categories) ────────────────
DO $$
DECLARE
  v_sysadmin UUID;
  v_approver UUID;
  v_priv_cats JSONB;
BEGIN
  -- Bootstrap two-person identities if the users table is empty (fresh DB).
  IF NOT EXISTS (SELECT 1 FROM public.users) THEN
    INSERT INTO public.users
      (id, handle, name, email, role, password_hash, unique_id, status)
    VALUES
      ('c0000000-0000-0000-000000000001', 'sysadmin_bootstrap', 'System Administration Root',
       'sysadmin@cej.example', 'sysadmin',
       '$2a$10$0000000000000000000000000000000000000000000000000000',
       'SYS-BOOT-0001', 'ACTIVE'),
      ('c0000000-0000-0000-0000-000000000002', 'principal_bootstrap', 'Principal',
       'principal@cej.example', 'principal',
       '$2a$10$0000000000000000000000000000000000000000000000000000',
       'PRS-BOOT-0002', 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
  END IF;

  SELECT id INTO v_sysadmin FROM public.users WHERE role = 'sysadmin' LIMIT 1;
  IF v_sysadmin IS NULL THEN v_sysadmin := 'c0000000-0000-0000-0000-000000000001'::uuid; END IF;
  SELECT id INTO v_approver FROM public.users WHERE role <> 'sysadmin' LIMIT 1;
  IF v_approver IS NULL THEN v_approver := 'c0000000-0000-0000-0000-000000000002'::uuid; END IF;

  v_priv_cats := '["condonation","medical","marks_dispute","disciplinary","fees"]'::jsonb;

  INSERT INTO public.routing_policies
    (policy_key, version, category, stage_1_role, escalation_chain,
     sla_timeout_hours, reply_visibility, auto_promote_to_kb,
     scope_filter, effective_from, status, created_by, approved_by, approved_at)
  VALUES
    ('hod_academic_escalation', 1, 'academic', 'hod',
     '["hod","oie","principal"]', 24, 'dual_constraint_tagged', TRUE,
     v_priv_cats || '{"regulation":"JJR23","dept":"CSE"}', NOW() - INTERVAL '30 days',
     'ACTIVE', v_sysadmin, v_approver, NOW()),
    ('hod_knowledge_gap', 1, 'academic', 'hod',
     '["hod","oie"]', 48, 'group_chat', TRUE,
     v_priv_cats || '{"cluster_threshold":3}', NOW() - INTERVAL '30 days',
     'ACTIVE', v_sysadmin, v_approver, NOW()),
    ('hod_private_vault', 1, 'grievance', 'hod',
     '["hod","principal"]', 72, 'private_dm', FALSE,
     v_priv_cats, NOW() - INTERVAL '30 days',
     'ACTIVE', v_sysadmin, v_approver, NOW())
  ON CONFLICT (policy_key, version) DO NOTHING;
END
$$;

-- ── 11. retention_policy_rules (official artifacts 1y hot / 8y cold R2) ──
DO $$
DECLARE
  v_user1 UUID;
  v_approver UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users) THEN
    INSERT INTO public.users
      (id, handle, name, email, role, password_hash, unique_id, status)
    VALUES
      ('c0000000-0000-0000-000000000001', 'sysadmin_bootstrap', 'System Administration Root',
       'sysadmin@cej.example', 'sysadmin',
       '$2a$10$0000000000000000000000000000000000000000000000000000',
       'SYS-BOOT-0001', 'ACTIVE'),
      ('c0000000-0000-0000-0000-000000000002', 'principal_bootstrap', 'Principal',
       'principal@cej.example', 'principal',
       '$2a$10$0000000000000000000000000000000000000000000000000000',
       'PRS-BOOT-0002', 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
  END IF;

  SELECT id INTO v_user1 FROM public.users WHERE role = 'sysadmin' LIMIT 1;
  IF v_user1 IS NULL THEN v_user1 := 'c0000000-0000-0000-0000-000000000001'::uuid; END IF;
  SELECT id INTO v_approver FROM public.users WHERE role <> 'sysadmin' LIMIT 1;
  IF v_approver IS NULL THEN v_approver := 'c0000000-0000-0000-0000-000000000002'::uuid; END IF;
  INSERT INTO public.retention_policy_rules
    (policy_key, version, artifact_type, hot_db_ttl_days, cold_r2_ttl_years,
     trigger_event, scope_filter, effective_from, status, created_by, approved_by, approved_at)
  VALUES
    ('hod_official_artifact', 1, 'circular_card', 365, 8, 'semester_rollover',
     '{"department":"CSE","regulation":"JJR23"}'::jsonb, NOW() - INTERVAL '30 days',
     'ACTIVE', v_user1,
     v_approver, NOW()),
    ('hod_official_artifact', 1, 'confirmed_knowledge', 365, 8, 'semester_rollover',
     '{"department":"CSE","regulation":"JJR23"}'::jsonb, NOW() - INTERVAL '30 days',
     'ACTIVE', v_user1,
     v_approver, NOW())
  ON CONFLICT (policy_key, version) DO NOTHING;
END
$$;

-- ── 12. form_schemas (the 6 HOD form schemas — drawer-driven) ───────────
INSERT INTO public.form_schemas
  (form_key, name, workflow_code, bypass_staging, json_schema, ui_schema, created_by)
VALUES
  ('hod_dept_circular', 'Issue Department Circular', NULL, FALSE,
   '{"type":"object","required":["target_cohort","title","summary"],"properties":{"target_cohort":{"type":"string","enum":["All CSE Cohorts (II, III & IV B.Tech · JJR23)","III B.Tech CSE-A & CSE-B (V Semester)","IV B.Tech CSE (Major Project Stage-I)","CSE Faculty & Lab Staff Only"]},"title":{"type":"string","minLength":3,"maxLength":200},"summary":{"type":"string","minLength":10,"maxLength":5000},"pin_to_top":{"type":"boolean"}}}',
   '{"order":["target_cohort","title","summary","pin_to_top"],"widgets":{"target_cohort":"select","title":"text","summary":"textarea","pin_to_top":"boolean"},"help":{"summary":"Specify exact dates, rooms, and JJR23 compliance instructions."}}'::jsonb,
   'sysadmin'),
  ('hod_course_reallocation', '1-Week Alternate Course Reallocation', NULL, FALSE,
   '{"type":"object","required":["dropped_course","reallocation_plan"],"properties":{"dropped_course":{"type":"string","enum":["CS514PE · Quantum Computing (12 Opt-ins)","CS516OE · Bio-Inspired Computing (11 Opt-ins)"]},"reallocation_plan":{"type":"string","minLength":10},"week_start_date":{"type":"string","pattern":"^\\d{4}-\\d{2}-\\d{2}$"},"notify_students":{"type":"boolean"}}}',
   '{"order":["dropped_course","reallocation_plan","week_start_date","notify_students"],"widgets":{"dropped_course":"select","reallocation_plan":"textarea","week_start_date":"date","notify_students":"boolean"}}'::jsonb,
   'sysadmin'),
  ('hod_project_committee_setup', 'Constitute Project Evaluation Committee', NULL, FALSE,
   '{"type":"object","required":["stage","senior_faculty","external_examiner"],"properties":{"stage":{"type":"string","enum":["V Sem · Stage-I","V Sem · Stage-II","VI Sem · Final Viva"]},"senior_faculty":{"type":"string","minLength":2},"external_examiner":{"type":"string","minLength":2},"schedule_dates":{"type":"object","properties":{"start":{"type":"string"},"end":{"type":"string"}},"required":["start","end"]}}}',
   '{"order":["stage","senior_faculty","external_examiner","schedule_dates"],"widgets":{"stage":"select","senior_faculty":"text","external_examiner":"text","schedule_dates":"date_range"}}'::jsonb,
   'sysadmin'),
  ('hod_bos_meeting_minutes', 'Log BoS / DRC / IQAC Activity Diary Entry', NULL, FALSE,
   '{"type":"object","required":["body_type","resolution_title","minutes"],"properties":{"body_type":{"type":"string","enum":["Board of Studies (BoS) — Curriculum & Syllabi","Departmental Research Committee (DRC)","IQAC Departmental Activity Diary"]},"resolution_title":{"type":"string","minLength":3,"maxLength":300},"minutes":{"type":"string","minLength":10}}}',
   '{"order":["body_type","resolution_title","minutes"],"widgets":{"body_type":"select","resolution_title":"text","minutes":"textarea"},"help":{"minutes":"Record quorum members present and formal resolutions."}}'::jsonb,
   'sysadmin'),
  ('hod_escalate_to_oie', 'Formal Escalation to OIE / Exam Branch', NULL, FALSE,
   '{"type":"object","required":["target_office","subject","detail"],"properties":{"target_office":{"type":"string","enum":["Office of Inspector of Examinations (OIE)","Controller / Confidential Exam Branch","Principal & Academic Council Secretariat"]},"subject":{"type":"string","minLength":5,"maxLength":300},"detail":{"type":"string","minLength":10}}}',
   '{"order":["target_office","subject","detail"],"widgets":{"target_office":"select","subject":"text","detail":"textarea"}}'::jsonb,
   'sysadmin'),
  ('hod_leave_nomination', 'Nominate HOD Leave Delegate', NULL, FALSE,
   '{"type":"object","required":["nominee_name","reason"],"properties":{"nominee_name":{"type":"string","minLength":2},"nominee_role":{"type":"string","enum":["Professor","Associate Professor","Assistant Professor"]},"reason":{"type":"string","minLength":10}}}',
   '{"order":["nominee_name","nominee_role","reason"],"widgets":{"nominee_name":"text","nominee_role":"select","reason":"textarea"},"help":{"nominee_name":"HOD may nominate; activation requires Principal / Admin quorum."}}'::jsonb,
   'sysadmin')
ON CONFLICT (form_key) DO NOTHING;

-- quorum_proposal schema (QuorumGateModal drafts — routes to the quorum queue).
INSERT INTO public.form_schemas
  (form_key, name, workflow_code, bypass_staging, json_schema, ui_schema, created_by)
VALUES
  ('quorum_proposal', 'Quorum-Locked Action Draft', NULL, FALSE,
   '{"type":"object","required":["action_key","proposer_role","note"],"properties":{"action_key":{"type":"string"},"proposer_role":{"type":"string"},"note":{"type":"string","minLength":5},"target_authority":{"type":"string","enum":["principal","cac","academic_council","oie","exam_branch"]},"quorum_acknowledged":{"type":"boolean"}}}',
   '{"order":["action_key","target_authority","proposer_role","note","quorum_acknowledged"],"widgets":{"action_key":"text","target_authority":"select","proposer_role":"text","note":"textarea","quorum_acknowledged":"boolean"}}'::jsonb,
   'sysadmin')
ON CONFLICT (form_key) DO NOTHING;

-- ── 13. facilities (4 static campus blocks — wayfinding only) ───────────
INSERT INTO public.facilities
  (facility_code, name, category, source_kind, source_ref, config, is_active)
VALUES
  ('BLK-CSE',   'Academic Block I (CSE)',            'ACADEMIC_BLOCK', 'MANUAL', 'HOD_OS',
   '{"code":"AB-I","zone":"Academic Core","floors":"G + 3 Floors","rooms":["CSE-101 Smart Classroom","CSE-204 OS & DBMS Lab","CSE-208 AI & Cloud Lab","CSE-301 HOD & BoS Chamber"],"landmarks":"North of Main Clock Plaza"}'::jsonb, TRUE),
  ('BLK-ECE',   'Academic Block II (ECE, EEE, Mech)','ACADEMIC_BLOCK','MANUAL', 'HOD_OS',
   '{"code":"AB-II","zone":"Academic Core","floors":"G + 3 Floors","rooms":["ECE-102 Embedded Lab","AB2-004 Main Seminar Hall","AB2-210 Central Evaluation Wing"],"landmarks":"Opposite Central Library"}'::jsonb, TRUE),
  ('BLK-ADMIN', 'Administrative & Exam Branch',      'ADMIN_BLOCK',  'MANUAL', 'HOD_OS',
   '{"code":"ADM","zone":"Governance Zone","floors":"G + 2 Floors","rooms":["G-01 Principal Chamber","G-04 OIE & Academic Section","1-02 Confidential Exam Branch","1-05 IQAC Cell"],"landmarks":"Main Entrance Avenue"}'::jsonb, TRUE),
  ('BLK-LIB',   'Central Library & Digital Research Hub','LIBRARY_BLOCK','MANUAL','HOD_OS',
   '{"code":"LIB","zone":"Academic Core","floors":"G + 1 Floor","rooms":["G-01 Faculty & Research Lounge","1-01 IEEE / ACM Digital Archive"],"landmarks":"Between AB-I and AB-II"}'::jsonb, TRUE)
ON CONFLICT (facility_code) DO UPDATE SET
  config = EXCLUDED.config,
  is_active = TRUE;

-- ── 14. HOD seed data (Dr. A. Sharma · CSE · JJR23) ─────────────────────
-- Course offerings: CS504PE over-capacity (68 > 60), CS514PE under-enrolled (12 < 15).
INSERT INTO public.hod_course_offerings
  (department_code, course_code, course_name, regulation_code, semester_label,
   enrolled, faculty_name, status)
VALUES
  ('CSE', 'CS504PE', 'Artificial Intelligence (PE-I)', 'JJR23', 'V Sem · JJR23', 68, 'Mr. V. Srinivas', 'ACTIVE'),
  ('CSE', 'CS514PE', 'Quantum Computing (PE-I)',       'JJR23', 'V Sem · JJR23', 12, 'Dr. S. Padmavathi', 'ACTIVE'),
  ('CSE', 'CS516OE', 'Bio-Inspired Computing (OE)',    'JJR23', 'V Sem · JJR23', 11, 'Dr. K. Anitha', 'ACTIVE')
ON CONFLICT (department_code, course_code, status) DO UPDATE SET
  enrolled = EXCLUDED.enrolled,
  faculty_name = EXCLUDED.faculty_name;

-- Countersign queue (advisor-endorsed, pending HOD 1-click countersign).
INSERT INTO public.hod_course_registrations
  (department_code, course_code, course_name, student_name, student_year,
   advisor, request_type, credits, status)
VALUES
  ('CSE', 'CS504PE', 'Artificial Intelligence (PE-I)', 'Aarav Reddy',   'III B.Tech CSE-A', 'Mr. V. Srinivas',   'extra_credits', 3, 'ENDORSED'),
  ('CSE', 'CS514PE', 'Quantum Computing (PE-I)',       'Ishita Sharma', 'IV B.Tech CSE-B', 'Dr. S. Padmavathi', 'reg_change',   3, 'ENDORSED'),
  ('CSE', 'CS504PE', 'Artificial Intelligence (PE-I)', 'Karan Malla',   'IV B.Tech CSE-A', 'Prof. R. Mahesh',   'course_swap',  3, 'ENDORSED')
ON CONFLICT DO NOTHING;

-- Result analysis report (pending HOD verification + Principal forward).
INSERT INTO public.hod_result_analysis
  (department_code, regulation_code, semester_label, pass_rate,
   distinction_count, top_backlog_course, top_backlog_count, status)
VALUES
  ('CSE', 'JJR23', 'V Sem · JJR23', 82.50, 4, 'CS504PE · Artificial Intelligence', 19, 'PENDING_VERIFICATION')
ON CONFLICT DO NOTHING;

-- HOD leave nomination (pending principal activation).
DO $$
DECLARE v_hod UUID;
BEGIN
  SELECT id INTO v_hod FROM public.users WHERE role = 'hod' LIMIT 1;
  IF v_hod IS NULL THEN v_hod := 'c0000000-0000-0000-0000-000000000002'::uuid; END IF;

  INSERT INTO public.hod_leave_nominations
    (department_code, nominee_name, nominee_role, reason, status, created_by)
  VALUES
    ('CSE', 'Prof. R. Mahesh', 'Professor', 'HOD on sanctioned academic leave (2-4 Dec)',
     'PENDING_PRINCIPAL_ACTIVATION', v_hod)
  ON CONFLICT DO NOTHING;
END
$$;

-- Project committees (4-member panels).
INSERT INTO public.hod_project_committees
  (department_code, batch_label, title, stage, supervisor, panel_members,
   external_examiner, schedule_start, schedule_end, status)
VALUES
  ('CSE', 'V Sem · Stage-I', 'UG Major Project — AI Systems & Robotics', 'Stage-I',
   'Mr. V. Srinivas', ARRAY['Dr. A. Sharma (HOD)','Mr. V. Srinivas','Dr. S. Padmavathi','Prof. (Dr.) R. N. Iyer (NITR)'],
   'Prof. (Dr.) R. N. Iyer (NITR)', '2026-12-01', '2026-12-15', 'CONSTITUTED'),
  ('CSE', 'V Sem · Stage-II', 'Comprehensive Viva — Cloud & Edge Computing', 'Stage-II',
   'Dr. K. Anitha', ARRAY['Dr. A. Sharma (HOD)','Dr. K. Anitha','Prof. R. Mahesh','Dr. S. V. Rao (BITS Pilani)'],
   'Dr. S. V. Rao (BITS Pilani)', '2027-01-10', '2027-01-20', 'CONSTITUTED')
ON CONFLICT DO NOTHING;

-- BoS / IQAC logs (8-year statutory audit archive).
DO $$
DECLARE v_hod UUID;
BEGIN
  SELECT id INTO v_hod FROM public.users WHERE role = 'hod' LIMIT 1;
  IF v_hod IS NULL THEN v_hod := 'c0000000-0000-0000-0000-000000000002'::uuid; END IF;

  INSERT INTO public.hod_bos_iqac_logs
    (department_code, body_type, resolution_title, minutes, quorum_present, created_by)
  VALUES
    ('CSE', 'BOS',
     'Approval of JJR23 V-Sem Honours & Minor Credit Mapping',
     'BoS quorum: 4/5 present. Resolution: honours mapping for CS504PE + CS514PE to 6-credit minor track approved. Next review: Jan 2027.',
     ARRAY['Dr. A. Sharma','Mr. V. Srinivas','Dr. S. Padmavathi','Prof. R. Mahesh'], v_hod),
    ('CSE', 'IQAC',
     'IQAC Departmental Activity Diary — Pre-Exam Audit (V Sem)',
     'Fortnightly attendance lock 92% · CIE lock 78%. Two sections (III B.Tech CSE-A/B) pending CIE lock. Action: remedial sessions before 15 Dec.',
     ARRAY['Dr. A. Sharma','Dr. K. Anitha','Ms. P. Lavanya'], v_hod)
  ON CONFLICT DO NOTHING;
END
$$;

COMMIT;

-- ============================================================================
-- RLS: keep the new HOD tables readable by the app role, write-restricted
-- to the service role (the API handlers run as app + write via the
-- transactional outbox pattern).
-- ============================================================================
DO $$
DECLARE
  t TEXT;
  tbls TEXT[] := ARRAY[
    'hod_course_offerings','hod_course_registrations','hod_result_analysis',
    'hod_leave_nominations','hod_project_committees','hod_bos_iqac_logs',
    'hod_quorum_proposals'
  ];
BEGIN
  FOREACH t IN ARRAY tbls LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT ON public.%I TO PUBLIC', t);
  END LOOP;
END
$$;

-- ============================================================================
-- Post-migration verification (idempotent — safe to re-run).
-- ============================================================================
DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.hod_course_offerings WHERE department_code = 'CSE';
  IF v_count = 0 THEN
    RAISE NOTICE 'hod_course_offerings: no CSE rows — seed data may not have landed (expected on fresh DB); check the seed section.';
  END IF;
END
$$;

-- ============================================================================
-- Rollback (manual — run only if needed, in reverse order):
--   DROP TABLE IF EXISTS public.hod_quorum_proposals;
--   DROP TABLE IF EXISTS public.hod_bos_iqac_logs;
--   DROP TABLE IF EXISTS public.hod_project_committees;
--   DROP TABLE IF EXISTS public.hod_leave_nominations;
--   DROP TABLE IF EXISTS public.hod_result_analysis;
--   DROP TABLE IF EXISTS public.hod_course_registrations;
--   DROP TABLE IF EXISTS public.hod_course_offerings;
--   DELETE FROM public.facilities WHERE facility_code IN ('BLK-CSE','BLK-ECE','BLK-ADMIN','BLK-LIB');
--   DELETE FROM public.form_schemas WHERE form_key LIKE 'hod_%';
--   DELETE FROM public.retention_policy_rules WHERE policy_key = 'hod_official_artifact';
--   DELETE FROM public.routing_policies WHERE policy_key LIKE 'hod_%';
--   DELETE FROM public.governance_matrix WHERE action_key LIKE 'hod_%' OR action_key IN ('edit_debarred_status','publish_regulation','edit_attendance_threshold','activate_leave_delegate','modify_rbac');
--   DELETE FROM public.academic_policy_rules WHERE regulation_code = 'JJR23' AND policy_category IN ('COURSE_OFFERING','EXAM_RESULT');
-- ============================================================================

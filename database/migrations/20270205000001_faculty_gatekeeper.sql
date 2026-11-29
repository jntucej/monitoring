-- Faculty Stage-1 Gatekeeper: register locks, amendments, CIE, KB, bridge,
-- delegation, approvals. Idempotent (IF NOT EXISTS + ON CONFLICT), effective-
-- dated policy-as-data in policy_versions.

CREATE TABLE IF NOT EXISTS public.attendance_register_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL,
  faculty_id UUID NOT NULL,
  period_label TEXT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_periods INT NOT NULL,
  mid_term_bonus_applied BOOLEAN NOT NULL DEFAULT false,
  lock_status TEXT NOT NULL DEFAULT 'OPEN',
  locked_at TIMESTAMPTZ,
  locked_by UUID,
  amendment_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reg_locks_class ON public.attendance_register_locks(class_id);

CREATE TABLE IF NOT EXISTS public.attendance_amendments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lock_id UUID NOT NULL,
  class_id UUID NOT NULL,
  student_id UUID NOT NULL,
  periods_credited INT NOT NULL,
  basis TEXT NOT NULL,
  audit_note TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'APPLIED',
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  applied_by UUID NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_amendments_class ON public.attendance_amendments(class_id);
CREATE INDEX IF NOT EXISTS idx_amendments_student ON public.attendance_amendments(student_id);

CREATE TABLE IF NOT EXISTS public.class_knowledge_clusters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID,
  subject_code TEXT,
  section_tag TEXT NOT NULL,
  topic TEXT NOT NULL,
  question TEXT NOT NULL,
  sample_questions JSONB NOT NULL DEFAULT '[]',
  abstention_count INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'OPEN',
  confirmed_at TIMESTAMPTZ,
  confirmed_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kg_clusters_class ON public.class_knowledge_clusters(class_id);
CREATE INDEX IF NOT EXISTS idx_kg_clusters_status ON public.class_knowledge_clusters(status);

CREATE TABLE IF NOT EXISTS public.bridge_replies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID,
  dispute_id UUID,
  escalated_id UUID,
  faculty_id UUID NOT NULL,
  student_id UUID,
  category TEXT NOT NULL DEFAULT 'knowledge_gap',
  body TEXT NOT NULL,
  post_public BOOLEAN NOT NULL DEFAULT false,
  outbox_event_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bridge_replies_faculty ON public.bridge_replies(faculty_id);

CREATE TABLE IF NOT EXISTS public.mentee_counseling_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL,
  student_id UUID NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_counseling_notes ON public.mentee_counseling_notes(faculty_id, student_id);

CREATE TABLE IF NOT EXISTS public.faculty_delegations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL,
  delegate_faculty_id UUID,
  delegate_label TEXT NOT NULL,
  leave_type TEXT NOT NULL,
  window_start DATE NOT NULL,
  window_end DATE NOT NULL,
  handover_notes TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_delegations_faculty ON public.faculty_delegations(faculty_id);

CREATE TABLE IF NOT EXISTS public.faculty_telegram_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL,
  form_key TEXT NOT NULL,
  title TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING_TELEGRAM',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_tg_approvals_faculty ON public.faculty_telegram_approvals(faculty_id);

-- Policy-as-data: faculty gatekeeper policy, effective-dated, versioned.
-- The full payload carries attendance/evaluation/routing thresholds so the
-- catalog layer serializes them — zero hardcoded constants in the frontend.
INSERT INTO public.policy_versions (policy_domain, version_label, status, scope_filter, config_payload)
VALUES
  ('faculty_gatekeeper', '2026.11.5-JJR23-full', 'ACTIVE',
   '{"regulation":"JJR23","department":"CSE"}'::jsonb,
   '{
     "governance_tier":"Stage-1 Gatekeeper",
     "knowledge_loop":"clustered_abstention_min_threshold",
     "attendance_policy": {
       "min_cie_pct": 75,
       "pass_cie_pct": 35,
       "mid_term_bonus_periods": 2,
       "absent_sentinel": -1,
       "condonation_pct": 65
     },
     "evaluation_schema": {
       "theory": [
         {"key":"mid_avg","label":"Mid Avg","max_marks":30},
         {"key":"assignments","label":"Assignments","max_marks":10}
       ],
       "lab": [
         {"key":"day_to_day","label":"Day-to-Day","max_marks":15},
         {"key":"lab_internal","label":"Lab Internal","max_marks":10}
       ]
     },
     "routing_policies": {
       "sla_timeout_hours": 24,
       "private_only_categories": ["condonation","medical","marks_dispute","disciplinary","fees"],
       "abstention_cluster_threshold": 2,
       "escalation_chain": ["faculty","hod","oie"]
     },
     "faculty_form_schemas": ["attendance_amendment","class_reschedule","lab_swap","leave_delegation","faculty_grievance"]
   }'::jsonb)
ON CONFLICT DO NOTHING;

-- Faculty nav: policy-as-data, no hardcoded nav arrays in the frontend.
CREATE TABLE IF NOT EXISTS public.faculty_nav_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  icon TEXT NOT NULL,
  href TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- Unique lock window: one register lock row per (class, fortnightly window).
-- Dedupe pre-existing duplicate seed rows first (keep the most recent lock).
DELETE FROM public.attendance_register_locks
WHERE id NOT IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY class_id, period_start, period_end ORDER BY locked_at DESC NULLS LAST) AS rn
    FROM public.attendance_register_locks
  ) x WHERE x.rn = 1
);
ALTER TABLE public.attendance_register_locks ADD CONSTRAINT uq_reg_lock_window UNIQUE (class_id, period_start, period_end);

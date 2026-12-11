-- 20271225000007_presence_and_dynamic_taxonomy.sql
-- Dynamic taxonomy definitions + presence ledger with categorization side-bucket.

CREATE TABLE IF NOT EXISTS public.taxonomy_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL DEFAULT 'cej',
  candidate_type text NOT NULL CHECK (candidate_type IN ('STUDENT','FACULTY','STAFF','WORKER','OPERATOR','VISITOR')),
  hierarchy_path text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, candidate_type)
);

INSERT INTO public.taxonomy_definitions (tenant_id, candidate_type, hierarchy_path) VALUES
  ('cej','STUDENT', ARRAY['department_code','branch_code','year_of_study','section_name']),
  ('cej','FACULTY', ARRAY['staff_category','primary_department_or_unit','designation']),
  ('cej','STAFF',   ARRAY['staff_category','primary_department_or_unit','designation']),
  ('cej','WORKER',  ARRAY['staff_category','primary_department_or_unit','designation']),
  ('cej','OPERATOR',ARRAY['staff_category','primary_department_or_unit','designation'])
ON CONFLICT (tenant_id, candidate_type) DO NOTHING;

-- Extend daily_face_time_ledger with presence + categorization fields (backward compat).
ALTER TABLE public.daily_face_time_ledger ADD COLUMN IF NOT EXISTS presence_status text NOT NULL DEFAULT 'ABSENT';
ALTER TABLE public.daily_face_time_ledger ADD COLUMN IF NOT EXISTS is_categorized boolean NOT NULL DEFAULT false;
ALTER TABLE public.daily_face_time_ledger ADD COLUMN IF NOT EXISTS missing_taxonomy_fields text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.daily_face_time_ledger ADD COLUMN IF NOT EXISTS resolved_taxonomy_path jsonb NOT NULL DEFAULT '{}'::jsonb;

-- presence_reconciliation_flags already has UNCATEGORIZED via new anomaly type.
ALTER TABLE public.presence_reconciliation_flags DROP CONSTRAINT IF EXISTS presence_reconciliation_flags_anomaly_type_check;
ALTER TABLE public.presence_reconciliation_flags ADD CONSTRAINT presence_reconciliation_flags_anomaly_type_check
  CHECK (anomaly_type IN ('ON_CAMPUS_BUNKING','PROXY_RISK','UNAPPROVED_MIDDAY_EXIT','LATE_CHECKIN','SHORT_SHIFT','UNCOVERED_POST','UNMATCHED_PUNCH','UNCATEGORIZED_ACTIVE_PUNCH'));

ALTER TABLE public.daily_face_time_ledger ENABLE ROW LEVEL SECURITY;

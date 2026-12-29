-- Configurable roll-number policy engine
CREATE TABLE IF NOT EXISTS roll_number_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  description text,
  format_template text NOT NULL,
  admission_year_token text NOT NULL DEFAULT 'ADMISSION_YEAR',
  institution_code text,
  program_code text,
  department_code text,
  sequence_length integer NOT NULL DEFAULT 4,
  sequence_start integer NOT NULL DEFAULT 1,
  sequence_scope text NOT NULL DEFAULT 'department',
  separator text,
  uniqueness_scope text NOT NULL DEFAULT 'institution',
  effective_from date,
  effective_until date,
  allow_manual_override boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','deprecated')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_roll_number_policies_tenant ON roll_number_policies(tenant_id);
CREATE INDEX IF NOT EXISTS idx_roll_number_policies_status ON roll_number_policies(status);

-- Roll number sequence counters (concurrency-safe)
CREATE TABLE IF NOT EXISTS roll_number_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id uuid NOT NULL REFERENCES roll_number_policies(id) ON DELETE CASCADE,
  scope_key text NOT NULL,
  current_value integer NOT NULL DEFAULT 0,
  last_issued_at timestamptz,
  UNIQUE (policy_id, scope_key)
);

CREATE TABLE IF NOT EXISTS roll_number_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_id uuid NOT NULL REFERENCES roll_number_policies(id) ON DELETE RESTRICT,
  user_id uuid,
  student_id uuid,
  issued_roll text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_by uuid,
  is_manual_override boolean NOT NULL DEFAULT false,
  override_reason text,
  metadata jsonb DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_roll_number_issues_roll ON roll_number_issues(issued_roll);
CREATE INDEX IF NOT EXISTS idx_roll_number_issues_policy ON roll_number_issues(policy_id);

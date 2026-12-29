-- Role assignment lifecycle (time-bounded role assignments with scope)
CREATE TABLE IF NOT EXISTS role_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL,
  scope_type text NOT NULL DEFAULT 'department',
  scope_id text,
  scope_name text,
  effective_start timestamptz NOT NULL DEFAULT now(),
  effective_end timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended','expired','revoked')),
  reason text,
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  approval_reference text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_role_assignments_user ON role_assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_role_assignments_role_scope ON role_assignments(role, scope_type, scope_id);
CREATE INDEX IF NOT EXISTS idx_role_assignments_status ON role_assignments(status);
CREATE INDEX IF NOT EXISTS idx_role_assignments_effective ON role_assignments(effective_start, effective_end);

-- Role assignment history (audit trail of changes)
CREATE TABLE IF NOT EXISTS role_assignment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role_assignment_id uuid NOT NULL REFERENCES role_assignments(id) ON DELETE CASCADE,
  action text NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  previous_values jsonb DEFAULT '{}'::jsonb,
  new_values jsonb DEFAULT '{}'::jsonb,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- User account lifecycle tracking
CREATE TABLE IF NOT EXISTS user_account_lifecycle (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('activated','suspended','deactivated','reactivated','session_revoked')),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reason text,
  effective_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_user_account_lifecycle_user ON user_account_lifecycle(user_id);

-- Unassigned users queue (users needing configuration)
CREATE TABLE IF NOT EXISTS unassigned_users_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  missing_config jsonb DEFAULT '{}'::jsonb,
  suggested_roles text[] DEFAULT '{}',
  valid_scopes text[] DEFAULT '{}',
  responsible_admin uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','resolved','escalated')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_unassigned_users_status ON unassigned_users_queue(status);

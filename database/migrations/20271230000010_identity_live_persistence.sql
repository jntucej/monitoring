-- ============================================================================
-- Migration: 20271230000010_identity_live_persistence.sql
-- Purpose: durable backing for the IAM v1 repositories that were in-memory
-- even in AUTH_MODE=live (user/session/role-permission/import/audit).
--   identity_import_batches : provisioning import ledger (was memory-only)
--   identity_audit_events   : IAM audit trail (was memory-only)
--   identity_role_permissions: role->permission grants (was memory join map)
-- Users/sessions/roles themselves persist in existing tables:
--   users (AccountStatus mapped onto users.status), sessions,
--   config_roles, user_roles. No existing table is altered.
-- Replay-safe: CREATE TABLE/INDEX IF NOT EXISTS + DO $$ RLS guards.
-- Rollback: DROP TABLE identity_import_batches, identity_audit_events,
--           identity_role_permissions.
-- ============================================================================
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'identity_import_batches') = 0 THEN
    CREATE TABLE IF NOT EXISTS identity_import_batches (
      id             text PRIMARY KEY,
      file_name      text NOT NULL DEFAULT '',
      total_rows     integer NOT NULL DEFAULT 0,
      created_count  integer NOT NULL DEFAULT 0,
      updated_count  integer NOT NULL DEFAULT 0,
      unchanged_count integer NOT NULL DEFAULT 0,
      rejected_count integer NOT NULL DEFAULT 0,
      duplicates_count integer NOT NULL DEFAULT 0,
      requires_review_count integer NOT NULL DEFAULT 0,
      status         text NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('completed','failed','partial','pending')),
      executed_at    timestamptz NOT NULL DEFAULT now(),
      errors         jsonb NOT NULL DEFAULT '[]'::jsonb,
      created_at     timestamptz NOT NULL DEFAULT now(),
      updated_at     timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE identity_import_batches ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS identity_import_batches_gate_app ON identity_import_batches;
    CREATE POLICY identity_import_batches_gate_app ON identity_import_batches FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'identity_audit_events') = 0 THEN
    CREATE TABLE IF NOT EXISTS identity_audit_events (
      id          text PRIMARY KEY,
      type        text NOT NULL,
      actor_id    text NOT NULL DEFAULT 'system',
      target_id   text NOT NULL DEFAULT '',
      detail      jsonb NOT NULL DEFAULT '{}'::jsonb,
      occurred_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_identity_audit_occurred ON identity_audit_events (occurred_at DESC);
    ALTER TABLE identity_audit_events ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS identity_audit_events_gate_app ON identity_audit_events;
    CREATE POLICY identity_audit_events_gate_app ON identity_audit_events FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END $$;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'identity_role_permissions') = 0 THEN
    CREATE TABLE IF NOT EXISTS identity_role_permissions (
      role_key       text NOT NULL,
      permission_key text NOT NULL,
      granted_at     timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (role_key, permission_key)
    );
    ALTER TABLE identity_role_permissions ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS identity_role_permissions_gate_app ON identity_role_permissions;
    CREATE POLICY identity_role_permissions_gate_app ON identity_role_permissions FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END $$;

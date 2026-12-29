-- Trigger to auto-register unassigned users in the queue
CREATE OR REPLACE FUNCTION check_user_assignment()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role IS NOT NULL AND NEW.role <> '' THEN
    -- User has a role, ensure they're not in the unassigned queue
    DELETE FROM unassigned_users_queue WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_user_assignment_check ON users;
CREATE TRIGGER trg_user_assignment_check
  AFTER INSERT OR UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION check_user_assignment();

-- Trigger to auto-register users with no role
CREATE OR REPLACE FUNCTION check_unassigned_user()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role IS NULL OR NEW.role = '' THEN
    INSERT INTO unassigned_users_queue (user_id, missing_config, suggested_roles, valid_scopes, status)
    VALUES (NEW.id, '{"missing_role": true}'::jsonb, ARRAY[]::text[], ARRAY[]::text[], 'pending')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_unassigned_user_check ON users;
CREATE TRIGGER trg_unassigned_user_check
  AFTER INSERT OR UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION check_unassigned_user();

-- Trigger to auto-end role assignments when user account is deactivated
CREATE OR REPLACE FUNCTION end_assignments_on_deactivation()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'SUSPENDED' OR NEW.status = 'INACTIVE' THEN
    UPDATE role_assignments SET status = 'revoked', updated_at = now()
    WHERE user_id = NEW.id AND status = 'active';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_end_assignments_on_deactivation ON users;
CREATE TRIGGER trg_end_assignments_on_deactivation
  AFTER UPDATE ON users
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION end_assignments_on_deactivation();

-- Trigger to record account lifecycle events
CREATE OR REPLACE FUNCTION record_account_lifecycle()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO user_account_lifecycle (user_id, action, reason, metadata)
    VALUES (
      NEW.id,
      CASE
        WHEN NEW.status = 'ACTIVE' THEN 'activated'
        WHEN NEW.status = 'SUSPENDED' THEN 'suspended'
        WHEN NEW.status = 'INACTIVE' THEN 'deactivated'
        ELSE 'status_changed'
      END,
      'Status changed from ' || COALESCE(OLD.status, 'null') || ' to ' || COALESCE(NEW.status, 'null'),
      jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status)
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_record_account_lifecycle ON users;
CREATE TRIGGER trg_record_account_lifecycle
  AFTER UPDATE ON users
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION record_account_lifecycle();

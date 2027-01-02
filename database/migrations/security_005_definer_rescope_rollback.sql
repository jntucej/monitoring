-- security_005_definer_rescope_rollback.sql
-- Rollback M5: restore the pre-migration state of the P0 functions,
-- the INVOKER-converted helpers, and the unpinned search_path fns.
-- Does NOT restore known-insecure GUC-trust silently beyond what was in
-- Phase 1 state; the P0 fns return to their Phase-1 GUC-trusting bodies
-- (documented trade-off: rollback is for undoing the hardening, not a
-- security improvement).
BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_005_rollback: refusing to run on %', current_database();
  END IF;
END $g$;

-- Restore INVOKER-converted fns back to SECURITY DEFINER.
ALTER FUNCTION public.is_operator(uuid)             SECURITY DEFINER;
ALTER FUNCTION public.is_super_admin(uuid)           SECURITY DEFINER;
ALTER FUNCTION public.is_sysadmin(uuid)              SECURITY DEFINER;
ALTER FUNCTION public.is_warden(uuid)                 SECURITY DEFINER;
ALTER FUNCTION public.get_guardian_wards(uuid)        SECURITY DEFINER;
ALTER FUNCTION public.get_supervised_locations(uuid)  SECURITY DEFINER;
ALTER FUNCTION public.get_user_department(uuid)       SECURITY DEFINER;
ALTER FUNCTION public.get_warden_hostel(uuid)         SECURITY DEFINER;
ALTER FUNCTION public.roll_format_is_valid(text)      SECURITY DEFINER;
ALTER FUNCTION public.can_user_authenticate(uuid)     SECURITY DEFINER;

-- Restore P0 fns to their Phase-1 GUC-trusting bodies.
-- (Original bodies from Phase 1; the GUC check is the pre-hardening state.)
CREATE OR REPLACE FUNCTION public.create_user_with_auth(
  p_name text, p_role text, p_unique_id text, p_email text, p_phone text,
  p_gate_id text, p_supervised_gates uuid[], p_assigned_hostel text,
  p_department_id text, p_can_view_gender boolean, p_status text,
  p_login_identifier text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = public, pg_temp
AS $f$
DECLARE v_caller_role text; v_user_id uuid;
BEGIN
  SELECT role INTO v_caller_role FROM users
  WHERE id = current_setting('app.current_user_id', true)::uuid;
  IF v_caller_role IS NULL OR v_caller_role != 'sysadmin' THEN
    RAISE EXCEPTION 'FORBIDDEN: Only system administrators can create users';
  END IF;
  IF p_unique_id IS NULL OR p_unique_id = '' THEN
    RAISE EXCEPTION 'INVALID_UNIQUE_ID: unique_id is required';
  END IF;
  v_user_id := gen_random_uuid();
  INSERT INTO users (id,name,role,unique_id,email,phone,location_id,
    supervised_locations,assigned_hostel,department_id,can_view_gender,status,
    auth_provider,last_password_change,updated_at,login_identifier)
  VALUES (v_user_id,p_name,p_role,p_unique_id,p_email,p_phone,p_gate_id,
    p_supervised_gates,p_assigned_hostel,p_department_id,p_can_view_gender,p_status,
    'email',NOW(),NOW(),p_login_identifier);
  RETURN v_user_id;
END;
$f$;

CREATE OR REPLACE FUNCTION public.create_user_with_auth(
  p_name text, p_role text, p_unique_id text, p_email text, p_phone text,
  p_gate_id uuid, p_supervised_gates uuid[], p_assigned_hostel text,
  p_department_id text, p_can_view_gender text[], p_status text,
  p_login_identifier text
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = public, pg_temp
AS $f$
DECLARE v_caller_role text; v_user_id uuid;
BEGIN
  SELECT role INTO v_caller_role FROM users
  WHERE id = current_setting('app.current_user_id', true)::uuid;
  IF v_caller_role IS NULL OR v_caller_role != 'sysadmin' THEN
    RAISE EXCEPTION 'FORBIDDEN: Only system administrators can create users';
  END IF;
  IF p_unique_id IS NULL OR p_unique_id = '' THEN
    RAISE EXCEPTION 'INVALID_UNIQUE_ID: unique_id is required';
  END IF;
  v_user_id := gen_random_uuid();
  INSERT INTO users (id,name,role,unique_id,email,phone,location_id,
    supervised_locations,assigned_hostel,department_id,can_view_gender,status,
    auth_provider,last_password_change,updated_at,login_identifier)
  VALUES (v_user_id,p_name,p_role,p_unique_id,p_email,p_phone,p_gate_id,
    p_supervised_gates,p_assigned_hostel,p_department_id,p_can_view_gender,p_status,
    'email',NOW(),NOW(),p_login_identifier);
  RETURN v_user_id;
END;
$f$;

CREATE OR REPLACE FUNCTION public.delete_user_with_auth(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = public, pg_temp
AS $f$
DECLARE v_caller_role text;
BEGIN
  SELECT role INTO v_caller_role FROM users
  WHERE id = current_setting('app.current_user_id', true)::uuid;
  IF v_caller_role IS NULL OR v_caller_role != 'sysadmin' THEN
    RAISE EXCEPTION 'FORBIDDEN: Only system administrators can delete users';
  END IF;
  IF p_user_id = current_setting('app.current_user_id', true)::uuid THEN
    RAISE EXCEPTION 'FORBIDDEN: Cannot delete own account';
  END IF;
  DELETE FROM users WHERE id = p_user_id;
  RETURN TRUE;
EXCEPTION WHEN OTHERS THEN
  RETURN FALSE;
END;
$f$;

-- search_path pinning on the 44 DEFINER fns is NOT removed. The INVOKER fns
-- return to DEFINER with their pre-M5 search_path; the P0 fns are rewritten
-- with search_path pinned (public, pg_temp). Pinning is a strict hardening
-- and leaving it is harmless — the rollback does not reopen shadowing risk.
COMMIT;

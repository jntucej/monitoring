-- security_005_definer_rescope.sql
-- M5: SECURITY DEFINER rescoping for all 44 public-schema DEFINER functions.
--   (1) Pin search_path on the 9 unpinned functions (shadowing risk).
--   (2) Audit: confirm no DEFINER fn remains PUBLIC-executable (proacl IS NULL).
--   (3) Rewire the 4 P0 GUC-trusting functions to the authenticated-identity
--       model: session_user='gate_app' + app.auth_verified='1' (set only after
--       gate_verify_auth passes) + role cross-check.
--   (4) Convert safe read-only DEFINER functions to SECURITY INVOKER.
--
-- Dependencies: security_001 (auth tables), security_002 (gate_verify_auth).
-- Applies to ISOLATED env first; production promotion is a separate step.
-- Idempotent: safe to re-apply (CREATE OR REPLACE + ALTER are idempotent).
BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_005: refusing to run on %', current_database();
  END IF;
END $g$;

-- ============================================================================
-- (1) Pin search_path on the 9 unpinned DEFINER functions.
--     pg_catalog first (never shadowed by a temp object), then public,
--     pg_temp last (explicit temp schema only).
-- ============================================================================
ALTER FUNCTION public.fn_maintain_class_student_count()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.fn_sync_academic_flag()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.roll_format_is_valid(text)
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.student_academic_status_two_person()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.trg_dispute_re_emit()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.trg_governance_meta_rule()
  SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.trg_policy_linter_gate()
  SET search_path = pg_catalog, public, pg_temp;
-- dblink_connect_u is overloaded; pin each unpinned variant.
DO $body$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'dblink_connect_u'
      AND p.prosecdef
      AND p.proconfig IS NULL
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = pg_catalog, public, pg_temp',
      r.oid::regprocedure
    );
  END LOOP;
END $body$;

-- ============================================================================
-- (2) PUBLIC EXECUTE audit: raise if any public-schema DEFINER fn still has
--     proacl IS NULL (= PUBLIC EXECUTE granted by default).
-- ============================================================================
DO $audit$
DECLARE bad_count integer;
BEGIN
  SELECT count(*) INTO bad_count
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prosecdef AND p.proacl IS NULL;
  IF bad_count > 0 THEN
    RAISE EXCEPTION 'security_005: % DEFINER function(s) still PUBLIC-executable', bad_count;
  END IF;
END $audit$;

-- ============================================================================
-- (3) P0 GUC-remediation.
--
-- The app establishes this context transaction-locally ONLY after
-- gate_verify_auth() returns true:
--   SELECT set_config('app.auth_verified', '1', true);
--   SELECT set_config('app.current_user_id', <sub>, true);
--   SELECT set_config('app.role', <role>, true);
--
-- Each P0 function now requires:
--   (a) session_user = 'gate_app'   (server-verified login; not forgeable)
--   (b) app.auth_verified = '1'     (a signed token was verified in this txn)
--   (c) the specific role check from the users table
-- ============================================================================

-- create_user_with_auth: signature per live catalog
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
  IF session_user IS DISTINCT FROM 'gate_app' THEN
    RAISE EXCEPTION 'create_user_with_auth: only gate_app connections may call (session_user=%)', session_user;
  END IF;
  IF current_setting('app.auth_verified', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'create_user_with_auth: no verified token context (app.auth_verified unset)';
  END IF;
  SELECT role INTO v_caller_role FROM public.users
  WHERE id = current_setting('app.current_user_id', true)::uuid;
  IF v_caller_role IS DISTINCT FROM 'sysadmin' THEN
    RAISE EXCEPTION 'create_user_with_auth: FORBIDDEN: only sysadmin can create users (got role=%)', v_caller_role;
  END IF;
  IF p_unique_id IS NULL OR p_unique_id = '' THEN
    RAISE EXCEPTION 'create_user_with_auth: INVALID_UNIQUE_ID: unique_id is required';
  END IF;
  v_user_id := gen_random_uuid();
  INSERT INTO public.users
    (id, name, role, unique_id, email, phone, location_id,
     supervised_locations, assigned_hostel, department_id,
     can_view_gender, status, auth_provider, last_password_change,
     updated_at, login_identifier)
  VALUES
    (v_user_id, p_name, p_role, p_unique_id, p_email, p_phone, p_gate_id,
     p_supervised_gates, p_assigned_hostel, p_department_id,
     p_can_view_gender, p_status, 'email', NOW(), NOW(), p_login_identifier);
  RETURN v_user_id;
END;
$f$;

-- create_user_with_auth (variant B: p_gate_id uuid, p_can_view_gender text[])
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
  IF session_user IS DISTINCT FROM 'gate_app' THEN
    RAISE EXCEPTION 'create_user_with_auth: only gate_app connections may call (session_user=%)', session_user;
  END IF;
  IF current_setting('app.auth_verified', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'create_user_with_auth: no verified token context (app.auth_verified unset)';
  END IF;
  SELECT role INTO v_caller_role FROM public.users
  WHERE id = current_setting('app.current_user_id', true)::uuid;
  IF v_caller_role IS DISTINCT FROM 'sysadmin' THEN
    RAISE EXCEPTION 'create_user_with_auth: FORBIDDEN: only sysadmin can create users (got role=%)', v_caller_role;
  END IF;
  IF p_unique_id IS NULL OR p_unique_id = '' THEN
    RAISE EXCEPTION 'create_user_with_auth: INVALID_UNIQUE_ID: unique_id is required';
  END IF;
  v_user_id := gen_random_uuid();
  INSERT INTO public.users
    (id, name, role, unique_id, email, phone, location_id,
     supervised_locations, assigned_hostel, department_id,
     can_view_gender, status, auth_provider, last_password_change,
     updated_at, login_identifier)
  VALUES
    (v_user_id, p_name, p_role, p_unique_id, p_email, p_phone, p_gate_id,
     p_supervised_gates, p_assigned_hostel, p_department_id,
     p_can_view_gender::boolean, p_status, 'email', NOW(), NOW(), p_login_identifier);
  RETURN v_user_id;
END;
$f$;

-- delete_user_with_auth
CREATE OR REPLACE FUNCTION public.delete_user_with_auth(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = public, pg_temp
AS $f$
DECLARE v_caller_role text;
BEGIN
  IF session_user IS DISTINCT FROM 'gate_app' THEN
    RAISE EXCEPTION 'delete_user_with_auth: only gate_app connections may call (session_user=%)', session_user;
  END IF;
  IF current_setting('app.auth_verified', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'delete_user_with_auth: no verified token context (app.auth_verified unset)';
  END IF;
  SELECT role INTO v_caller_role FROM public.users
  WHERE id = current_setting('app.current_user_id', true)::uuid;
  IF v_caller_role IS DISTINCT FROM 'sysadmin' THEN
    RAISE EXCEPTION 'delete_user_with_auth: FORBIDDEN: only sysadmin can delete users (got role=%)', v_caller_role;
  END IF;
  IF p_user_id = current_setting('app.current_user_id', true)::uuid THEN
    RAISE EXCEPTION 'delete_user_with_auth: FORBIDDEN: cannot delete own account';
  END IF;
  DELETE FROM public.users WHERE id = p_user_id;
  RETURN TRUE;
  EXCEPTION
    WHEN foreign_key_violation THEN
      -- FK cascade blocked by a child row: expected operational failure.
      RETURN FALSE;
    WHEN unique_violation THEN
      RETURN FALSE;
    WHEN OTHERS THEN
      -- Security-gate RAISEs above (session_user, auth_verified, role,
      -- self-delete) and all unexpected errors PROPAGATE. Only known
      -- data-class errors are masked as false.
      RAISE;
END;
$f$;

-- process_location_scan: TABLE-returning (RETURN QUERY). Preserves all
-- original dedup/manual/gate-scope logic and adds the two Phase 2 gates
-- (session_user + app.auth_verified) before any state is read or written.
CREATE OR REPLACE FUNCTION public.process_location_scan(
  p_scan_id uuid, p_user_id uuid, p_direction varchar, p_reason varchar,
  p_gate_id uuid, p_gate_name varchar, p_operator_id uuid, p_operator_name varchar,
  p_timestamp timestamptz, p_is_manual boolean, p_dup_window_minutes integer DEFAULT 5
)
RETURNS TABLE(inserted_log jsonb, is_duplicate boolean)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = public, pg_temp
AS $f$
DECLARE
  v_caller uuid;
  v_caller_role text;
  v_caller_gate uuid;
  v_recent_id uuid;
  v_recent_manual_id uuid;
  v_log jsonb;
  v_now timestamptz := now();
  v_ts timestamptz;
  v_reason text;
  v_auth_method text;
BEGIN
  -- Phase 2 gate (a): only direct gate_app connections.
  IF session_user IS DISTINCT FROM 'gate_app' THEN
    RAISE EXCEPTION 'process_location_scan: only gate_app connections may call (session_user=%)', session_user;
  END IF;
  -- Phase 2 gate (b): a signed token was verified in this transaction.
  IF current_setting('app.auth_verified', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'process_location_scan: no verified token context (app.auth_verified unset)';
  END IF;
BEGIN
  v_caller := current_setting('app.current_user_id', true)::uuid;
EXCEPTION WHEN OTHERS THEN
  v_caller := NULL;
END;
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'FORBIDDEN: no caller identity';
  END IF;
  SELECT role, location_id INTO v_caller_role, v_caller_gate
    FROM public.users WHERE id = v_caller AND status = 'ACTIVE';
  IF v_caller_role IS NULL
     OR v_caller_role NOT IN ('operator','admin','sysadmin','principal','supervisor') THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  IF v_caller_role = 'operator' AND v_caller_gate IS NOT NULL
     AND v_caller_gate <> p_gate_id THEN
    RAISE EXCEPTION 'FORBIDDEN';
  END IF;
  v_ts := coalesce(p_timestamp, v_now);
  IF v_ts < v_now - interval '5 minutes' OR v_ts > v_now + interval '5 minutes' THEN
    v_ts := v_now;
  END IF;
  v_reason := nullif(trim(p_reason), '');
  v_auth_method := CASE WHEN p_is_manual THEN 'MANUAL' ELSE 'QR' END;

  SELECT id INTO v_recent_id
  FROM public.movement_logs
  WHERE user_id = p_user_id AND direction = p_direction
    AND timestamp >= (v_now - (p_dup_window_minutes || ' minutes')::interval)
    AND NOT is_manual
  ORDER BY timestamp DESC LIMIT 1 FOR UPDATE;
  IF v_recent_id IS NOT NULL THEN
    SELECT to_jsonb(m.*) INTO v_log FROM public.movement_logs m WHERE id = v_recent_id;
    RETURN QUERY SELECT v_log, true;
    RETURN;
  END IF;

  SELECT id INTO v_recent_manual_id
  FROM public.movement_logs
  WHERE user_id = p_user_id AND direction = p_direction
    AND timestamp >= (v_now - INTERVAL '60 seconds')
    AND is_manual = TRUE
  ORDER BY timestamp DESC LIMIT 1 FOR UPDATE;
  IF v_recent_manual_id IS NOT NULL AND p_is_manual THEN
    RAISE EXCEPTION 'DUPLICATE_MANUAL_SCAN_WITHIN_60S: A manual scan was already recorded for this user/direction within the last 60 seconds.';
  END IF;
  IF v_recent_manual_id IS NOT NULL AND NOT p_is_manual THEN
    RAISE EXCEPTION 'DUPLICATE_SCAN_WITHIN_60S: A manual scan was already recorded for this user/direction within the last 60 seconds.';
  END IF;

  IF NOT p_is_manual THEN
    BEGIN
      INSERT INTO public.movement_logs
        (id, user_id, direction, reason, location_id, location_name,
         operator_id, operator_name, timestamp, is_manual, is_correction,
         auth_method, punch_at, received_at)
      VALUES
        (p_scan_id, p_user_id, p_direction, v_reason, p_gate_id, p_gate_name,
         v_caller, p_operator_name, v_ts, false, false,
         v_auth_method, v_ts, NOW());
    EXCEPTION WHEN unique_violation THEN
      SELECT to_jsonb(m.*) INTO v_log FROM public.movement_logs m
       WHERE m.user_id = p_user_id AND m.direction = p_direction
         AND public.movement_minute_bucket(m.timestamp) = public.movement_minute_bucket(v_ts)
       ORDER BY m.timestamp DESC LIMIT 1;
      IF v_log IS NOT NULL THEN
        RETURN QUERY SELECT v_log, true;
        RETURN;
      END IF;
      RAISE;
    END;
  ELSE
    INSERT INTO public.movement_logs
      (id, user_id, direction, reason, location_id, location_name,
       operator_id, operator_name, timestamp, is_manual, is_correction,
       auth_method, punch_at, received_at)
    VALUES
      (p_scan_id, p_user_id, p_direction, v_reason, p_gate_id, p_gate_name,
       v_caller, p_operator_name, v_ts, true, false,
       v_auth_method, v_ts, NOW());
  END IF;

  SELECT to_jsonb(m.*) INTO v_log FROM public.movement_logs m WHERE id = p_scan_id;
  RETURN QUERY SELECT v_log, false;
END;
$f$;

-- create_audit_log_on_user_change: trigger fn. No token in trigger context.
-- Documented contract: fires as DEFINER owner on users DML; delegates to
-- audit_log_entry() (which is itself DEFINER and writes auth.audit_log_entries).
-- The actor identity for ROLE_CHANGED / ACCOUNT_STATUS_CHANGED events uses
-- app.current_user_id (set by withTransaction before the DML); falls back
-- to NULL (system) when absent.
CREATE OR REPLACE FUNCTION public.create_audit_log_on_user_change()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = public, pg_temp
AS $f$
DECLARE v_actor uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.audit_log_entry('USER_CREATED', NULL, 'System', 'system',
      jsonb_build_object('user_id', NEW.id, 'role', NEW.role));
  ELSIF TG_OP = 'UPDATE' THEN
    BEGIN
      v_actor := current_setting('app.current_user_id', true)::uuid;
    EXCEPTION WHEN OTHERS THEN
      v_actor := NULL;
    END;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      PERFORM public.audit_log_entry('ROLE_CHANGED', v_actor, NULL, NULL,
        jsonb_build_object('user_id', NEW.id, 'old_role', OLD.role, 'new_role', NEW.role));
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      PERFORM public.audit_log_entry('ACCOUNT_STATUS_CHANGED', v_actor, NULL, NULL,
        jsonb_build_object('user_id', NEW.id, 'old_status', OLD.status, 'new_status', NEW.status));
    END IF;
  END IF;
  RETURN NEW;
END;
$f$;

-- ============================================================================
-- (4) Convert safe read-only DEFINER functions to SECURITY INVOKER.
--     These only read tables the caller already has SELECT on; INVOKER
--     enforces RLS/privileges on the caller directly.
-- ============================================================================
ALTER FUNCTION public.is_operator(uuid)             SECURITY INVOKER;
ALTER FUNCTION public.is_super_admin(uuid)          SECURITY INVOKER;
ALTER FUNCTION public.is_sysadmin(uuid)              SECURITY INVOKER;
ALTER FUNCTION public.is_warden(uuid)                SECURITY INVOKER;
ALTER FUNCTION public.get_guardian_wards(uuid)       SECURITY INVOKER;
ALTER FUNCTION public.get_supervised_locations(uuid) SECURITY INVOKER;
ALTER FUNCTION public.get_user_department(uuid)      SECURITY INVOKER;
ALTER FUNCTION public.get_warden_hostel(uuid)        SECURITY INVOKER;
ALTER FUNCTION public.roll_format_is_valid(text)     SECURITY INVOKER;
ALTER FUNCTION public.can_user_authenticate(uuid)    SECURITY INVOKER;

COMMIT;

-- ============================================================================
-- ROLLBACK (inverse order)
-- ============================================================================
-- ALTER FUNCTION public.is_operator(uuid) SECURITY DEFINER;
-- ALTER FUNCTION public.is_super_admin(uuid) SECURITY DEFINER;
-- ... restore original DEFINER status + original bodies for P0 fns
-- (original bodies preserved in git history / Phase 1 baseline)

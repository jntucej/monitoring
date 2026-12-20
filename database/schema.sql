
-- ============================================================================
-- CI BASELINE — NOT FOR NEW SCHEMA
--
-- This file is loaded by scripts/check-migrations.sh and
-- scripts/check-schema-drift.sh as the baseline BEFORE replaying migrations.
-- It MUST stay compatible with all migrations in database/migrations/.
--
-- For NEW schema changes: always add a migration file. Never edit this file
-- without verifying CI still passes.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- SECTION 1: GATES + UNIFIED IDENTITY
-- ============================================================================

-- 1.1 LOCATIONS (data-driven; id is a generated UUID, location_code is the stable label)
CREATE TABLE IF NOT EXISTS locations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_code  TEXT UNIQUE NOT NULL,
  name       TEXT NOT NULL,
  location   TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT 'main',
  is_active  BOOLEAN NOT NULL DEFAULT TRUE,
  latitude   DOUBLE PRECISION,
  longitude  DOUBLE PRECISION,
  allowed_radius_meters INTEGER DEFAULT 200,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- 1.2 USERS (single unified identity; 1:1 with auth.users.id)
--     role = access level. unique_id = fixed human-facing identifier
--     (roll number for students, employee id for staff, phone/email otherwise).
CREATE TABLE IF NOT EXISTS users (
  id                   UUID PRIMARY KEY,
  unique_id            VARCHAR(50) UNIQUE NOT NULL,
  handle               TEXT UNIQUE,
  name                 TEXT NOT NULL,
  role                 TEXT NOT NULL
                       CHECK (role IN ('operator','admin','sysadmin','supervisor','guardian','parent','hod','student','warden','faculty','staff','worker','visitor','caretaker','deputy_warden','hostel_manager','principal','vice_principal','oie','exam_branch','exam_superintendent','mess_incharge','emo')),
  email                TEXT UNIQUE NOT NULL,
  phone                TEXT,
  department_id        TEXT,
  photo_url            TEXT,
  qr_code              TEXT,
  thumbprint_hash      TEXT,
  thumbprint_verified_at TIMESTAMPTZ,
  location_id              UUID REFERENCES locations(id) ON DELETE SET NULL,
  supervised_locations     UUID[],
  assigned_hostel      TEXT,
  can_view_gender      TEXT[],
  status               TEXT NOT NULL DEFAULT 'ACTIVE'
                       CHECK (status IN ('ACTIVE','LOCKED','SUSPENDED','DISABLED','DEPROVISIONED')),
  auth_provider        TEXT NOT NULL DEFAULT 'email',
  login_identifier     TEXT UNIQUE,
  pin_hash             TEXT,
  totp_secret          TEXT,
  session_version      INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT,
  initial_pin_hash     TEXT,
  flag_status          TEXT CHECK (flag_status IN ('OVERDUE', 'UNAUTHORIZED_EXIT', 'NO_GATE_PASS', 'SUSPENDED', 'CURFEW_VIOLATION', 'MANUAL_LOCKDOWN')),
  last_password_change TIMESTAMPTZ,
  pin_set_by UUID REFERENCES users(id),
  pin_set_at TIMESTAMPTZ,
  pin_must_change BOOLEAN NOT NULL DEFAULT FALSE,
  password_must_change BOOLEAN NOT NULL DEFAULT FALSE,
  failed_login_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  is_kiosk_default   BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at         TIMESTAMPTZ,
  dob                DATE,
  approval_password_hash TEXT,


  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_one_kiosk_default
  ON public.users (is_kiosk_default)
  WHERE is_kiosk_default = TRUE;
ALTER TABLE users DROP CONSTRAINT IF EXISTS fk_users_auth;
-- 1.3 STUDENT DETAILS (optional layer for anyone who is a student;
--     keyed by user_id so it stays indexable, NOT a separate identity)
CREATE TABLE IF NOT EXISTS student_details (
  user_id            UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  roll               VARCHAR(20) UNIQUE NOT NULL,
  year               INTEGER,
  section            VARCHAR(5),
  class_id           UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  batch              VARCHAR(10),
  guardian_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  student_type       VARCHAR(5) CHECK (student_type IN ('HM','HF','DM','DF')),
  gender             VARCHAR(10) CHECK (gender IN ('male','female')),
  hostel_block       VARCHAR(10),
  room_number        VARCHAR(10),
  hostel_curfew_time VARCHAR(10) DEFAULT '21:00',
  warden_id          UUID REFERENCES users(id) ON DELETE SET NULL
);

-- 1.4 EMPLOYEE DETAILS (optional layer for faculty/staff/worker; keyed by user_id)
CREATE TABLE IF NOT EXISTS employee_details (
  user_id       UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  employee_id   VARCHAR(20) UNIQUE NOT NULL,
  designation   VARCHAR(100),
  joining_date  DATE,
  is_hod        BOOLEAN DEFAULT FALSE,
  department_id VARCHAR(20)
);
-- ============================================================================
-- SECTION 2: OPERATIONAL TABLES (keyed by user_id)
-- ============================================================================

-- 2.1 MOVEMENT LOGS (every scan; every user's own in/out; drives auto toggle)
CREATE TABLE IF NOT EXISTS movement_logs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  direction        TEXT NOT NULL CHECK (direction IN ('IN','OUT')),
  reason           TEXT,
  location_id          UUID REFERENCES locations(id) ON DELETE CASCADE,
  location_name        TEXT NOT NULL,
  operator_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  operator_name    TEXT,
  timestamp        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_manual        BOOLEAN NOT NULL DEFAULT FALSE,
  is_correction    BOOLEAN NOT NULL DEFAULT FALSE,
  original_log_id  UUID REFERENCES movement_logs(id) ON DELETE SET NULL,
  correction_reason TEXT
);

-- 2.2 CAMPUS OCCUPANCY (current IN/OUT per user)
CREATE TABLE IF NOT EXISTS campus_occupancy (
  user_id        UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_status TEXT NOT NULL CHECK (current_status IN ('IN','OUT')),
  last_location_id   UUID REFERENCES locations(id) ON DELETE SET NULL,
  last_log_id    UUID REFERENCES movement_logs(id) ON DELETE SET NULL,
  last_updated   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.3 DAILY LOCATION STATS (one row per date + location; rolls to a fresh row at midnight
--     so counters naturally reset to 0 each new day, while historical days persist)
CREATE TABLE IF NOT EXISTS daily_stats (
  date           DATE NOT NULL,
  location_id        UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  location_code      TEXT,
  entries        BIGINT NOT NULL DEFAULT 0,
  exits          BIGINT NOT NULL DEFAULT 0,
  peak_hour      INTEGER,
  peak_count     INTEGER,
  on_campus_last INTEGER,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (date, location_id)
);

-- 2.3 VISITOR LOGS (visitor users' check-in/out; keyed by user_id)
CREATE TABLE IF NOT EXISTS visitor_logs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  check_in_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_out_at TIMESTAMPTZ,
  host_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  purpose      VARCHAR(200),
  status       VARCHAR(20) NOT NULL DEFAULT 'active'
               CHECK (status IN ('active','completed'))
);

-- 2.4 EXIT PASSES (exit requests/approvals; the person requesting is the user)
CREATE TABLE IF NOT EXISTS location_passes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  roll                TEXT NOT NULL,
  requester_name      TEXT NOT NULL,
  department          TEXT,
  reason              TEXT NOT NULL CHECK (reason IN ('Home Out','Day Out','Leave','Regular','Outing','Emergency','daily_outing','day_pass','home_out','Daily Outing','Day Pass','Special Leave','Weekend Outing')),
  from_datetime       TIMESTAMPTZ NOT NULL,
  to_datetime         TIMESTAMPTZ NOT NULL,
  description         TEXT,
  requested_by_id     UUID REFERENCES users(id),
  requested_by_name   TEXT,
  requested_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  guardian_status     TEXT NOT NULL DEFAULT 'PENDING'
                      CHECK (guardian_status IN ('PENDING','APPROVED','REJECTED','APPROVED_PARENT','APPROVED_ADMIN','COMPLETED')),
  admin_status        TEXT NOT NULL DEFAULT 'PENDING'
                      CHECK (admin_status IN ('PENDING','APPROVED','REJECTED','APPROVED_PARENT','APPROVED_ADMIN','COMPLETED')),
  final_status        TEXT NOT NULL DEFAULT 'PENDING'
                      CHECK (final_status IN ('PENDING','APPROVED','REJECTED','APPROVED_PARENT','APPROVED_ADMIN','COMPLETED')),
  guardian_comment    TEXT,
  admin_comment       TEXT,
  guardian_approver_id UUID REFERENCES users(id),
  admin_approver_id   UUID REFERENCES users(id),
  qr_code             TEXT NOT NULL
);

-- 2.5 ALERTS (security/safety events)
CREATE TABLE IF NOT EXISTS alerts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity     TEXT NOT NULL CHECK (severity IN ('low','medium','high','critical')),
  title        TEXT NOT NULL,
  message      TEXT NOT NULL,
  location_id      UUID REFERENCES locations(id) ON DELETE SET NULL,
  user_unique_id TEXT,
  timestamp    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved     BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_at  TIMESTAMPTZ,
  resolved_by  UUID REFERENCES users(id)
);

-- Supervisor location-claim codes (20261226000001). One-time, human-readable
-- claim strings: an operator enters one at the kiosk and is assigned to
-- that location. Only the SHA-256 hash is stored; plaintext returned once at
-- mint time. Scoped to one location, one-use, revocable, expiring.
CREATE TABLE IF NOT EXISTS public.location_claim_codes (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code_hash     TEXT NOT NULL,
    location_id       UUID NOT NULL,
    operator_name_label TEXT,
    generated_by  UUID,
    expires_at    TIMESTAMPTZ NOT NULL,
    used_at       TIMESTAMPTZ,
    used_by       UUID,
    revoked       BOOLEAN NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT location_claim_codes_gate_fk
        FOREIGN KEY (location_id) REFERENCES public.locations (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS location_claim_codes_lookup
    ON public.location_claim_codes (code_hash, location_id, revoked, used_at);
CREATE INDEX IF NOT EXISTS location_claim_codes_gate
    ON public.location_claim_codes (location_id, created_at DESC);

-- ============================================================================
-- SECTION 3: PLATFORM TABLES
-- ============================================================================

-- 3.1 NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
  id             TEXT PRIMARY KEY,
  type           TEXT NOT NULL,
  priority       TEXT NOT NULL CHECK (priority IN ('low','medium','high','critical')),
  title          TEXT NOT NULL,
  message        TEXT NOT NULL,
  recipient_id   TEXT NOT NULL,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('user','role','department','all', 'parent')),
  channels       TEXT[] NOT NULL DEFAULT ARRAY['in_app'],
  data           JSONB,
  delivered_at   TIMESTAMPTZ,
  read_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id     TEXT PRIMARY KEY,
  channels    JSONB NOT NULL DEFAULT '{"push": true, "sms": true, "email": true, "in_app": true}',
  types       JSONB NOT NULL DEFAULT '{}',
  quiet_hours JSONB,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notification_push_queue (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id TEXT REFERENCES notifications(id) ON DELETE CASCADE,
  user_id         TEXT NOT NULL,
  title           TEXT NOT NULL,
  message         TEXT NOT NULL,
  data            JSONB,
  status          TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','failed','dead_letter')),
  attempts        INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notification_sms_queue (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id TEXT REFERENCES notifications(id) ON DELETE CASCADE,
  phone_number    TEXT NOT NULL,
  message         TEXT NOT NULL,
  status          TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','failed','dead_letter')),
  attempts        INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS notification_email_queue (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id TEXT REFERENCES notifications(id) ON DELETE CASCADE,
  email           TEXT NOT NULL,
  subject         TEXT NOT NULL,
  body            TEXT NOT NULL,
  status          TEXT DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','failed','dead_letter')),
  attempts        INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.2 AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action     VARCHAR(50) NOT NULL,
  user_id    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  user_name  VARCHAR(100),
  user_role  VARCHAR(50),
  details    JSONB DEFAULT '{}'::jsonb,
  ip_address VARCHAR(45),
  user_agent TEXT,
  timestamp  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT audit_logs_action_known CHECK (
    action::text = ANY (
ARRAY[
    '20261231000001',
    '2FA_SETUP_INITIATED',
    'ACCOUNT_STATUS_CHANGED',
    'ADMIN_EXPORT',
    'ADMIN_STREAM_OTHER_USER',
    'ALERT_RESOLVED',
    'ALERT_RESOLVE_DENIED',
    'ANTI_RAGGING_CASE_FILED',
    'ANTI_RAGGING_INVESTIGATED',
    'ANTI_RAGGING_REPORTED',
    'ANTI_RAGGING_RESOLVED',
    'BACKUP_CREATED',
    'BACKUP_RESTORED',
    'BACKUP_VERIFIED',
    'BACK_GATE_GEO_MISMATCH',
    'BATCH_PROMOTION',
    'BULK_STUDENT_UPDATE',
    'BULK_USER_IMPORT',
    'CANARY_ALERT_TRIGGERED',
    'CANARY_TRIPWIRE_SENTINEL',
    'COMPLAINT_ACKNOWLEDGED',
    'COMPLAINT_ATTACHMENTS_ADDED',
    'COMPLAINT_AUTHORITY_CALL',
    'COMPLAINT_COSIGNED',
    'COMPLAINT_CREATED',
    'COMPLAINT_ESCALATED',
    'COMPLAINT_REOPENED',
    'COMPLAINT_RESOLVED',
    'COMPLAINT_SLA_BREACHED',
    'COMPLAINT_SLA_WARNING',
    'COMPLAINT_UPDATED',
    'CRON_REPORTS_EXECUTED',
    'CURFEW_VIOLATION',
    'CUSTOM_REASON_CREATED',
    'CUSTOM_REASON_DELETED',
    'CUSTOM_REASON_UPDATED',
    'DATA_EXPORTED',
    'DELEGATION_CREATED',
    'DELEGATION_REVOKED',
    'DELEGATION_RULE_CREATED',
    'DELEGATION_RULE_DELETED',
    'DELEGATION_RULE_MATCHED',
    'DELEGATION_RULE_UPDATED',
    'DELEGATION_TRANSFERRED',
    'DEVICE_SETTING_UPDATED',
    'DEV_CONTACT_SENT',
    'DEV_CONTACT_SUBMITTED',
    'EMERGENCY_BROADCAST',
    'EMERGENCY_MFA_TOKEN_GENERATED',
    'ENROLLMENT_CODE_ISSUED',
    'ENROLLMENT_CODE_REDEEMED',
    'ENROLLMENT_CODE_REJECTED',
    'FILE_UPLOADED',
    'FIRST',
    'GATE_OFFLINE',
    'GATE_ONLINE',
    'GATE_PASS_APPROVED',
    'GATE_PASS_BULK_APPROVED',
    'GATE_PASS_CREATED',
    'GATE_PASS_REJECTED',
    'GATE_PASS_UPDATED',
    'GATE_SCAN_RECORDED',
    'GUARDIAN_UNVERIFIED',
    'GUARDIAN_VERIFIED',
    'HOD_CROSS_DEPT_ATTEMPT',
    'LOGIN',
    'LOGIN_FAILED',
    'LOGOUT',
    'MANUAL_ENTRY_AUTHORIZED',
    'MANUAL_ENTRY_DENIED',
    'MANUAL_LOCKDOWN',
    'MEAL_OPT_IN',
    'MEAL_OPT_OUT',
    'MEAL_OPT_OUT_CREATED',
    'MEAL_OPT_OUT_DELETED',
    'MEAL_TOKEN_REDEEMED',
    'MESS_PREFERENCE_UPDATED',
    'MESS_SPECIAL_EVENT_CREATED',
    'MESS_SPECIAL_INTEREST_SAVED',
    'MESS_TOKEN_GENERATED',
    'MESS_TOKEN_REVOKED',
    'MESS_TOKEN_SERVED',
    'MESS_TOKEN_VERIFIED',
    'MESS_TOKEN_VERIFY_FAILED',
    'MESS_SERVE_NOT_ELIGIBLE',
    'MFA_ENROLL_REPLAY_BLOCKED',
    'MFA_OVERRIDE_ACTIVE',
    'MFA_RECOVERY_CODES_REGENERATED',
    'MFA_REQUIRED_FOR_ADMIN_CHANGED',
    'MOBILE_ENROLLMENT_CODE_ISSUED',
    'MOVEMENT_CREATED',
    'NO_GATE_PASS',
    'OPERATOR_GATE_ASSIGNED',
    'OPERATOR_KIOSK_SESSION',
    'OVERDUE',
    'PASSWORD_CHANGED',
    'PASSWORD_CHANGE_REQUIRED',
    'PASSWORD_EXPIRED',
    'PASS_APPROVED',
    'PASS_CONSUMED_ON_SCAN',
    'PASS_CREATED',
    'PASS_REJECTED',
    'PERMISSION_BIOMETRIC_VERIFIED',
    'PERMISSION_BULK_ACTION',
    'PERMISSION_CHANGED',
    'PERMISSION_DOCUMENT_SIGNED',
    'PERMISSION_DOCUMENT_UPLOADED',
    'PERMISSION_REQUEST_APPROVED',
    'PERMISSION_REQUEST_CANCELLED',
    'PERMISSION_REQUEST_COMPLETED',
    'PERMISSION_REQUEST_CREATED',
    'PERMISSION_REQUEST_ESCALATED',
    'PERMISSION_REQUEST_FORWARDED',
    'PERMISSION_REQUEST_REJECTED',
    'PERMISSION_REQUEST_SUBMITTED',
    'PERMISSION_REQUEST_UPDATED',
    'PG_TEST',
    'PHOTO_CAPTURED',
    'PHOTO_CAPTURE_CONSENT_DENIED',
    'PIN_CHANGED',
    'PIN_LOGIN_FAILED',
    'PIN_LOGIN_SUCCESS',
    'PREDICTIONS_RETRAINED',
    'REFRESH_REVOKED_TOKEN_USED',
    'RETENTION_CLEANUP',
    'RETENTION_RUN',
    'ROLE_CHANGED',
    'ROLE_GRANTED',
    'ROLE_REGISTRY_CHANGED',
    'ROLE_REVOKED',
    'MFA_ENROLLED',
    'MFA_VERIFIED',
    'MFA_CHALLENGE_CREATED',
    'MFA_FAILED',
    'OPERATOR_ACTION_PENDING_CREATED',
    'STEP_UP_VERIFIED',
    'IP_BLOCKED',
    'IP_ALLOWLIST_UPDATED',
    'ACCOUNT_LOCKED_BY_USER',
    'SCAN_CORRECTED',
    'SCAN_CREATED',
    'SCAN_REJECTED',
    'SECURITY_SETTINGS_UPDATE',
    'SESSION_FORCE_REVOKED',
    'SESSION_VERSION_BUMP',
    'SESSION_DEVICE_MISMATCH',
    'SMART_SCHEDULE_APPLIED',
    'SOS_ALERT_CLEARED',
    'SOS_ALERT_RAISED',
    'SOS_ALERT_RESPONDED',
    'SOS_RAISED',
    'SOS_RESOLVED',
    'SSO_CONFIG_UPDATE',
    'STUDENT_TYPE_CHANGED_AT_ENTRY',
    'SUPPORT_TICKET_UPDATED',
    'SUSPENDED',
    'SYSTEM_CONFIG_CHANGED',
    'THUMBPRINT_CLEARED',
    'THUMBPRINT_REGISTERED',
    'TRUETEST',
    'UNAUTHORIZED_EXIT',
    'USER_CREATED',
    'USER_DEACTIVATED',
    'USER_DELETED',
    'USER_ONBOARDED',
    'USER_UPDATED',
    'VISITOR_CHECK_IN',
    'VISITOR_CHECK_OUT',
    'X',
    'test_sv'
  ]
    )
  )
);

-- 3.3 API METRICS
CREATE TABLE IF NOT EXISTS api_metrics (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  path          VARCHAR(255) NOT NULL,
  method        VARCHAR(10) NOT NULL,
  status_code   INTEGER NOT NULL,
  response_time INTEGER NOT NULL,
  error         TEXT,
  timestamp     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.4 SYSTEM ALERTS
CREATE TABLE IF NOT EXISTS system_alerts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity    VARCHAR(20) NOT NULL CHECK (severity IN ('info','warning','critical')),
  message     TEXT NOT NULL,
  details     JSONB DEFAULT '{}'::jsonb,
  resolved    BOOLEAN DEFAULT FALSE,
  resolved_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3.5 BACKUPS
CREATE TABLE IF NOT EXISTS backups (
  id           VARCHAR(100) PRIMARY KEY,
  filename     VARCHAR(255) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  size         BIGINT NOT NULL,
  table_count  INTEGER NOT NULL,
  record_count INTEGER NOT NULL,
  created_by   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status       VARCHAR(20) NOT NULL CHECK (status IN ('pending','completed','failed')),
  error        TEXT
);

-- 3.6 WEBAUTHN, ALERT RULES, SECURITY, TICKETS, PREDICTIONS & GATE RULES
CREATE TABLE IF NOT EXISTS webauthn_credentials (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id TEXT UNIQUE NOT NULL,
  public_key TEXT NOT NULL,
  counter BIGINT NOT NULL DEFAULT 0,
  transports TEXT[] DEFAULT '{}',
  device_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS public.enrollment_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'mobile' CHECK (purpose IN ('mobile', 'web_bootstrap', 'pin_reset', 'role_bootstrap')),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_enroll_user_active
  ON public.enrollment_codes (user_id, purpose, expires_at)
  WHERE used_at IS NULL;

ALTER TABLE public.enrollment_codes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'enrollment_codes' AND policyname = 'service_role_all_enrollment_codes'
  ) THEN
    DROP POLICY IF EXISTS "service_role_all_enrollment_codes" ON public;
    CREATE POLICY "service_role_all_enrollment_codes" ON public.enrollment_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;


CREATE TABLE IF NOT EXISTS alert_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  metric TEXT NOT NULL,
  threshold DOUBLE PRECISION NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 5,
  severity TEXT NOT NULL DEFAULT 'warning' CHECK (severity IN ('critical', 'warning', 'info', 'low', 'medium', 'high')),
  channel TEXT NOT NULL DEFAULT 'opsgenie',
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  id TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- sso_config / sso_authorization_states / two_factor_* were removed by the
-- 20261216000000 (MFA subsystem removal) and 20261228000000 (SSO subsystem
-- removal) migrations. They no longer exist in the live schema and are not
-- declared here; schema.sql tracks the post-migration state.



CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  ticket_number TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'system_issue',
  priority TEXT NOT NULL DEFAULT 'medium',
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  assigned_to TEXT,
  assigned_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_ticket_comments (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  comment TEXT NOT NULL,
  is_internal BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS location_access_rules (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL DEFAULT 'ALL',
  rule_name TEXT NOT NULL,
  days_of_week JSONB NOT NULL DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
  start_time TEXT NOT NULL DEFAULT '06:00',
  end_time TEXT NOT NULL DEFAULT '22:00',
  action TEXT NOT NULL DEFAULT 'allow',
  priority INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  override_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.predictions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type                     VARCHAR(50) NOT NULL,
  target                   VARCHAR(100) NOT NULL,
  predicted_value          DOUBLE PRECISION NOT NULL,
  confidence_interval_low  DOUBLE PRECISION NOT NULL,
  confidence_interval_high DOUBLE PRECISION NOT NULL,
  timestamp                TIMESTAMPTZ NOT NULL,
  model_version            VARCHAR(20) DEFAULT 'v1.0-arima',
  created_at               TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_predictions_type_timestamp
  ON public.predictions (type, timestamp DESC);

CREATE TABLE IF NOT EXISTS zones (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  type VARCHAR(50) NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 500,
  location_ids TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
-- ============================================================================
-- SECTION 4: FUNCTIONS (all SECURITY DEFINER with locked search_path)
-- ============================================================================

-- 4.1 ROLE HELPERS (avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin(p_uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path = public
AS $function$
SELECT EXISTS (
 SELECT 1 FROM public.users
 WHERE id = p_uid AND role IN ('admin', 'sysadmin')
)
$function$;

CREATE OR REPLACE FUNCTION is_sysadmin(user_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE r TEXT; BEGIN
  SELECT role INTO r FROM users WHERE id = user_id; RETURN r = 'sysadmin';
EXCEPTION WHEN OTHERS THEN RETURN FALSE; END; $$;

CREATE OR REPLACE FUNCTION is_warden(user_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE r TEXT; BEGIN
  SELECT role INTO r FROM users WHERE id = user_id; RETURN r = 'warden';
EXCEPTION WHEN OTHERS THEN RETURN FALSE; END; $$;

CREATE OR REPLACE FUNCTION is_operator(user_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE r TEXT; BEGIN
  SELECT role INTO r FROM users WHERE id = user_id; RETURN r = 'operator';
EXCEPTION WHEN OTHERS THEN RETURN FALSE; END; $$;



-- 4.2 SCOPE HELPERS
CREATE OR REPLACE FUNCTION get_guardian_wards(p_guardian_id UUID)
RETURNS UUID[] LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE(array_agg(sd.user_id), ARRAY[]::UUID[]) FROM student_details sd WHERE sd.guardian_id = p_guardian_id; $$;

CREATE OR REPLACE FUNCTION get_warden_hostel(p_user_id UUID)
RETURNS TEXT LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ SELECT assigned_hostel FROM users WHERE id = p_user_id; $$;

CREATE OR REPLACE FUNCTION get_supervised_locations(p_user_id UUID)
RETURNS UUID[] LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE(supervised_locations, ARRAY[]::UUID[]) FROM users WHERE id = p_user_id; $$;

CREATE OR REPLACE FUNCTION get_user_department(p_user_id UUID)
RETURNS TEXT LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$ SELECT department_id FROM users WHERE id = p_user_id; $$;

-- 4.3 AUTH UTILITIES
CREATE OR REPLACE FUNCTION resolve_login_identifier(p_login_id TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN RETURN (SELECT email FROM users WHERE login_identifier = p_login_id);
EXCEPTION WHEN NO_DATA_FOUND THEN RETURN NULL; END; $$;

CREATE OR REPLACE FUNCTION can_user_authenticate(p_user_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id) THEN RETURN FALSE; END IF;
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_user_id AND status = 'ACTIVE') THEN RETURN FALSE; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN RETURN FALSE; END IF;
  RETURN TRUE;
END; $$;

CREATE OR REPLACE FUNCTION invalidate_all_user_sessions(p_user_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.users
  SET session_version = session_version + 1, updated_at = NOW()
  WHERE id = p_user_id;

  RETURN FOUND;
END;
$$;
REVOKE EXECUTE ON FUNCTION invalidate_all_user_sessions(UUID) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION invalidate_all_user_sessions(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION invalidate_all_user_sessions(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION process_location_scan(
  p_scan_id UUID,
  p_user_id UUID,
  p_direction VARCHAR,
  p_reason VARCHAR,
  p_location_id UUID,
  p_location_name VARCHAR,
  p_operator_id UUID,
  p_operator_name VARCHAR,
  p_timestamp TIMESTAMPTZ,
  p_is_manual BOOLEAN,
  p_dup_window_minutes INT DEFAULT 5
)
RETURNS TABLE (
  inserted_log JSONB,
  is_duplicate BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_recent_id UUID;
  v_log JSONB;
BEGIN
  SELECT id INTO v_recent_id
  FROM movement_logs
  WHERE user_id = p_user_id
    AND direction = p_direction
    AND timestamp >= (p_timestamp - (p_dup_window_minutes || ' minutes')::INTERVAL)
  ORDER BY timestamp DESC
  LIMIT 1
  FOR UPDATE;

  IF v_recent_id IS NOT NULL THEN
    SELECT to_jsonb(m.*) INTO v_log
    FROM movement_logs m
    WHERE id = v_recent_id;

    RETURN QUERY SELECT v_log, TRUE;
    RETURN;
  END IF;

  INSERT INTO movement_logs (
    id, user_id, direction, reason, location_id, location_name,
    operator_id, operator_name, timestamp, is_manual, is_correction
  ) VALUES (
    p_scan_id, p_user_id, p_direction, p_reason, p_location_id, p_location_name,
    p_operator_id, p_operator_name, p_timestamp, p_is_manual, FALSE
  );

  SELECT to_jsonb(m.*) INTO v_log
  FROM movement_logs m
  WHERE id = p_scan_id;

  RETURN QUERY SELECT v_log, FALSE;
END;
$$;
-- 4.4 SECURED USER PROVISIONING (sysadmin only)
CREATE OR REPLACE FUNCTION create_user_with_auth(
  p_name TEXT, p_role TEXT, p_unique_id TEXT, p_email TEXT, p_phone TEXT,
  p_location_id UUID, p_supervised_locations UUID[], p_assigned_hostel TEXT,
  p_department_id TEXT, p_can_view_gender TEXT[],
  p_status TEXT, p_login_identifier TEXT
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE v_caller_role TEXT; v_user_id UUID; BEGIN
  SELECT role INTO v_caller_role FROM users WHERE id = current_setting('app.current_user_id', true)::uuid;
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
  VALUES (v_user_id,p_name,p_role,p_unique_id,p_email,p_phone,p_location_id,
    p_supervised_locations,p_assigned_hostel,p_department_id,p_can_view_gender,p_status,
    'email',NOW(),NOW(),p_login_identifier);
  RETURN v_user_id;
END; $$;

CREATE OR REPLACE FUNCTION delete_user_with_auth(p_user_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE v_caller_role TEXT; BEGIN
  SELECT role INTO v_caller_role FROM users WHERE id = current_setting('app.current_user_id', true)::uuid;
  IF v_caller_role IS NULL OR v_caller_role != 'sysadmin' THEN
    RAISE EXCEPTION 'FORBIDDEN: Only system administrators can delete users (soft delete)';
  END IF;
  IF p_user_id = current_setting('app.current_user_id', true)::uuid THEN RAISE EXCEPTION 'FORBIDDEN: Cannot delete own account'; END IF;
  UPDATE users SET deleted_at = NOW() WHERE id = p_user_id; RETURN FOUND;
EXCEPTION WHEN OTHERS THEN RETURN FALSE; END; $$;

-- 4.5 OCCUPANCY ENGINE (auto IN/OUT toggle)
CREATE OR REPLACE FUNCTION update_campus_occupancy_on_movement()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public
AS $$ DECLARE v_user UUID; BEGIN
  v_user := NEW.user_id;
  IF v_user IS NOT NULL THEN
    INSERT INTO campus_occupancy (user_id, current_status, last_location_id, last_log_id, last_updated)
    VALUES (v_user, NEW.direction, NEW.location_id, NEW.id, NEW.timestamp)
    ON CONFLICT (user_id) DO UPDATE
    SET current_status = EXCLUDED.current_status,
        last_location_id   = EXCLUDED.last_location_id,
        last_log_id    = EXCLUDED.last_log_id,
        last_updated   = EXCLUDED.last_updated;
  END IF;
  RETURN NEW;
END; $$;

-- 4.5b DAILY GATE STATS ENGINE (per-day rollup; a new date row = automatic midnight reset)
CREATE OR REPLACE FUNCTION update_daily_stats_on_movement()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public
AS $$ DECLARE v_date DATE; v_code TEXT; BEGIN
  -- Day boundary follows the movement's recorded timestamp (UTC day), matching the
  -- analytics routes. A movement after local midnight creates a brand-new (date, location)
  -- row, so today's counters start from zero automatically.
  v_date := (NEW.timestamp AT TIME ZONE 'Asia/Kolkata')::date;
  SELECT location_code INTO v_code FROM gates WHERE id = NEW.location_id;
  IF v_code IS NULL THEN
    v_code := NEW.location_name;
  END IF;
  INSERT INTO daily_stats (date, location_id, location_code, entries, exits, updated_at)
  VALUES (
    v_date,
    NEW.location_id,
    v_code,
    CASE WHEN NEW.direction = 'IN'  THEN 1 ELSE 0 END,
    CASE WHEN NEW.direction = 'OUT' THEN 1 ELSE 0 END,
    NOW()
  )
  ON CONFLICT (date, location_id) DO UPDATE
  SET entries    = daily_stats.entries + EXCLUDED.entries,
      exits      = daily_stats.exits  + EXCLUDED.exits,
      location_code  = EXCLUDED.location_code,
      updated_at = NOW();
  RETURN NEW;
END; $$;

-- 4.6 AUDIT TRIGGER FUNCTIONS
CREATE OR REPLACE FUNCTION audit_log_entry(p_action TEXT, p_user_id UUID, p_user_name TEXT, p_role TEXT, p_details JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  INSERT INTO audit_logs (action, user_id, user_name, user_role, details)
  VALUES (p_action, p_user_id, p_user_name, p_role, p_details);
END; $$;

CREATE OR REPLACE FUNCTION create_audit_log_on_movement()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE v_role TEXT; BEGIN
  SELECT role INTO v_role FROM users WHERE id = NEW.operator_id;
  PERFORM audit_log_entry('MOVEMENT_CREATED', NEW.operator_id, NEW.operator_name, v_role,
    jsonb_build_object('direction', NEW.direction,'user', NEW.user_id,
      'unique_id', (SELECT unique_id FROM users WHERE id = NEW.user_id),
      'gate', NEW.location_name));
  RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION create_audit_log_on_pass_insert()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE v_role TEXT; BEGIN
  SELECT role INTO v_role FROM users WHERE id = NEW.requested_by_id;
  PERFORM audit_log_entry('GATE_PASS_CREATED', NEW.requested_by_id, NEW.requested_by_name, v_role,
    jsonb_build_object('pass_id', NEW.id,'requester', NEW.requester_name,'roll', NEW.roll,'reason', NEW.reason));
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION create_audit_log_on_pass_update()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ DECLARE v_approver UUID; v_name TEXT; v_role TEXT; BEGIN
  IF NEW.final_status IS DISTINCT FROM OLD.final_status THEN
    v_approver := COALESCE(NEW.admin_approver_id, NEW.guardian_approver_id);
    SELECT name, role INTO v_name, v_role FROM users WHERE id = v_approver;
    PERFORM audit_log_entry(
      CASE NEW.final_status WHEN 'APPROVED' THEN 'GATE_PASS_APPROVED'
        WHEN 'REJECTED' THEN 'GATE_PASS_REJECTED' ELSE 'GATE_PASS_UPDATED' END,
      v_approver, v_name, v_role,
      jsonb_build_object('pass_id', NEW.id,'old_status', OLD.final_status,'new_status', NEW.final_status));
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION create_audit_log_on_user_change()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM audit_log_entry('USER_CREATED', NULL, 'System', 'system',
      jsonb_build_object('user_id', NEW.id,'role', NEW.role));
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      PERFORM audit_log_entry('ROLE_CHANGED', current_setting('app.current_user_id', true)::uuid, NULL, NULL,
        jsonb_build_object('user_id', NEW.id,'old_role', OLD.role,'new_role', NEW.role));
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      PERFORM audit_log_entry('ACCOUNT_STATUS_CHANGED', current_setting('app.current_user_id', true)::uuid, NULL, NULL,
        jsonb_build_object('user_id', NEW.id,'old_status', OLD.status,'new_status', NEW.status));
    END IF;
  END IF;
  RETURN NEW;
END; $$;

-- 4.7 [REMOVED] notify_session_invalidation: pg_notify channel had no listener; sessions table already enforces invalidation via RLS

-- 4.8 UPDATED_AT MAINTENANCE
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public
AS $$ BEGIN
  NEW.updated_at = NOW(); RETURN NEW;
END; $$;

-- Automatic Auth User Sync Trigger (creates public.users profile when auth.users is created)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  -- ponytail: no-op on self-hosted; user creation is handled by the API layer
  RETURN NEW;
END; $$;
-- ============================================================================
-- SECTION 5: TRIGGERS
-- ============================================================================
-- Supabase auth-sync trigger removed; user creation handled by API layer.
DROP TRIGGER IF EXISTS trg_occupancy_on_movement ON movement_logs;
CREATE TRIGGER trg_occupancy_on_movement
  AFTER INSERT ON movement_logs FOR EACH ROW EXECUTE FUNCTION update_campus_occupancy_on_movement();
DROP TRIGGER IF EXISTS trg_daily_stats_on_movement ON movement_logs;
CREATE TRIGGER trg_daily_stats_on_movement
  AFTER INSERT ON movement_logs FOR EACH ROW EXECUTE FUNCTION update_daily_stats_on_movement();
DROP TRIGGER IF EXISTS trg_audit_on_movement ON movement_logs;
CREATE TRIGGER trg_audit_on_movement
  AFTER INSERT ON movement_logs FOR EACH ROW EXECUTE FUNCTION create_audit_log_on_movement();
DROP TRIGGER IF EXISTS trg_audit_on_pass_insert ON location_passes;
CREATE TRIGGER trg_audit_on_pass_insert
  AFTER INSERT ON location_passes FOR EACH ROW EXECUTE FUNCTION create_audit_log_on_pass_insert();
DROP TRIGGER IF EXISTS trg_audit_on_pass_update ON location_passes;
CREATE TRIGGER trg_audit_on_pass_update
  AFTER UPDATE ON location_passes FOR EACH ROW EXECUTE FUNCTION create_audit_log_on_pass_update();
DROP TRIGGER IF EXISTS trg_audit_on_user_change ON users;
CREATE TRIGGER trg_audit_on_user_change
  AFTER INSERT OR UPDATE ON users FOR EACH ROW EXECUTE FUNCTION create_audit_log_on_user_change();
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
DROP TRIGGER IF EXISTS trg_notif_prefs_updated_at ON notification_preferences;
CREATE TRIGGER trg_notif_prefs_updated_at
  BEFORE UPDATE ON notification_preferences FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============================================================================
-- SECTION 6: ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE users                     ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations                     ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_details           ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_details          ENABLE ROW LEVEL SECURITY;
ALTER TABLE movement_logs             ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_stats               ENABLE ROW LEVEL SECURITY;
ALTER TABLE campus_occupancy          ENABLE ROW LEVEL SECURITY;
ALTER TABLE visitor_logs              ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_passes               ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications             ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_preferences  ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_push_queue   ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_sms_queue    ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_email_queue  ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs                ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_metrics               ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_alerts             ENABLE ROW LEVEL SECURITY;
ALTER TABLE backups                   ENABLE ROW LEVEL SECURITY;

-- 6.1 USERS (self + admin scope)
DROP POLICY IF EXISTS users_select_own ON users;
CREATE POLICY users_select_own   ON users FOR SELECT TO authenticated USING (id = current_setting('app.current_user_id', true)::uuid);
DROP POLICY IF EXISTS users_select_admin ON users;
CREATE POLICY users_select_admin ON users FOR SELECT TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS users_update_own ON users;
CREATE POLICY users_update_own   ON users FOR UPDATE TO authenticated USING (id = current_setting('app.current_user_id', true)::uuid) WITH CHECK (id = current_setting('app.current_user_id', true)::uuid);
DROP POLICY IF EXISTS users_update_admin ON users;
CREATE POLICY users_update_admin ON users FOR UPDATE TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid)) WITH CHECK (is_admin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS users_update_roles ON users;
CREATE POLICY users_update_roles ON users FOR UPDATE TO authenticated USING (is_sysadmin(current_setting('app.current_user_id', true)::uuid)) WITH CHECK (is_sysadmin(current_setting('app.current_user_id', true)::uuid));

-- 6.2 LOCATIONS (broad authenticated read of active locations; admin manages; service all)
DROP POLICY IF EXISTS locations_select_active ON locations;
CREATE POLICY locations_select_active ON locations FOR SELECT TO authenticated USING (is_active = TRUE);
DROP POLICY IF EXISTS locations_select_admin ON locations;
CREATE POLICY locations_select_admin  ON locations FOR SELECT TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS locations_all_service ON locations;
CREATE POLICY locations_all_service   ON locations FOR ALL TO service_role USING (true) WITH CHECK (true);
-- 6.3 STUDENT DETAILS (broad read; warden scoped; admin manage)
DROP POLICY IF EXISTS sdetails_select_auth ON student_details;
CREATE POLICY sdetails_select_auth    ON student_details FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sdetails_select_owner ON student_details;
CREATE POLICY sdetails_select_owner   ON student_details FOR SELECT TO authenticated USING (user_id = current_setting('app.current_user_id', true)::uuid);
DROP POLICY IF EXISTS sdetails_select_warden ON student_details;
CREATE POLICY sdetails_select_warden  ON student_details FOR SELECT TO authenticated
  USING (is_warden(current_setting('app.current_user_id', true)::uuid) AND hostel_block = get_warden_hostel(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS sdetails_manage_admin ON student_details;
CREATE POLICY sdetails_manage_admin   ON student_details FOR ALL TO authenticated
  USING (is_admin(current_setting('app.current_user_id', true)::uuid)) WITH CHECK (is_admin(current_setting('app.current_user_id', true)::uuid));

-- 6.4 EMPLOYEE DETAILS (broad read; admin manage)
DROP POLICY IF EXISTS edetails_select_auth ON employee_details;
CREATE POLICY edetails_select_auth    ON employee_details FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS edetails_select_owner ON employee_details;
CREATE POLICY edetails_select_owner   ON employee_details FOR SELECT TO authenticated USING (user_id = current_setting('app.current_user_id', true)::uuid);
DROP POLICY IF EXISTS edetails_manage_admin ON employee_details;
CREATE POLICY edetails_manage_admin   ON employee_details FOR ALL TO authenticated
  USING (is_admin(current_setting('app.current_user_id', true)::uuid)) WITH CHECK (is_admin(current_setting('app.current_user_id', true)::uuid));

-- 6.5 MOVEMENT LOGS (operator scope = own location; admin broad; self = own trail; insert by operator/admin/warden)
DROP POLICY IF EXISTS mlog_select_operator ON movement_logs;
CREATE POLICY mlog_select_operator ON movement_logs FOR SELECT TO authenticated
  USING (is_operator(current_setting('app.current_user_id', true)::uuid) AND location_id = (SELECT location_id FROM users WHERE id = current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS mlog_select_staff ON movement_logs;
CREATE POLICY mlog_select_staff  ON movement_logs FOR SELECT TO authenticated
  USING (is_admin(current_setting('app.current_user_id', true)::uuid) OR is_warden(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS mlog_select_own ON movement_logs;
CREATE POLICY mlog_select_own    ON movement_logs FOR SELECT TO authenticated USING (user_id = current_setting('app.current_user_id', true)::uuid);
DROP POLICY IF EXISTS mlog_insert_staff ON movement_logs;
CREATE POLICY mlog_insert_staff  ON movement_logs FOR INSERT TO authenticated
  WITH CHECK (is_operator(current_setting('app.current_user_id', true)::uuid) OR is_admin(current_setting('app.current_user_id', true)::uuid) OR is_warden(current_setting('app.current_user_id', true)::uuid));

-- 6.5b DAILY STATS (operator own location; staff broad; admin read all; service writes/backfills)
DROP POLICY IF EXISTS dstats_select_operator ON daily_stats;
CREATE POLICY dstats_select_operator ON daily_stats FOR SELECT TO authenticated
  USING (is_operator(current_setting('app.current_user_id', true)::uuid) AND location_id = (SELECT location_id FROM users WHERE id = current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS dstats_select_staff ON daily_stats;
CREATE POLICY dstats_select_staff ON daily_stats FOR SELECT TO authenticated
  USING (is_admin(current_setting('app.current_user_id', true)::uuid) OR is_warden(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS dstats_select_own ON daily_stats;
CREATE POLICY dstats_select_own   ON daily_stats FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS dstats_all_service ON daily_stats;
CREATE POLICY dstats_all_service ON daily_stats FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 6.6 CAMPUS OCCUPANCY (operator own location; staff broad; self)
DROP POLICY IF EXISTS occ_select_operator ON campus_occupancy;
CREATE POLICY occ_select_operator ON campus_occupancy FOR SELECT TO authenticated
  USING (is_operator(current_setting('app.current_user_id', true)::uuid) AND last_location_id = (SELECT location_id FROM users WHERE id = current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS occ_select_staff ON campus_occupancy;
CREATE POLICY occ_select_staff   ON campus_occupancy FOR SELECT TO authenticated
  USING (is_admin(current_setting('app.current_user_id', true)::uuid) OR is_warden(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS occ_select_own ON campus_occupancy;
CREATE POLICY occ_select_own     ON campus_occupancy FOR SELECT TO authenticated USING (user_id = current_setting('app.current_user_id', true)::uuid);

-- 6.7 VISITOR LOGS (broad authenticated; inserts by operators/admin)
DROP POLICY IF EXISTS vlogs_select_auth ON visitor_logs;
CREATE POLICY vlogs_select_auth ON visitor_logs FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS vlogs_insert_auth ON visitor_logs;
CREATE POLICY vlogs_insert_auth ON visitor_logs FOR INSERT TO authenticated
  WITH CHECK (is_operator(current_setting('app.current_user_id', true)::uuid) OR is_admin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS vlogs_update_auth ON visitor_logs;
CREATE POLICY vlogs_update_auth ON visitor_logs FOR UPDATE TO authenticated
  USING (is_operator(current_setting('app.current_user_id', true)::uuid) OR is_admin(current_setting('app.current_user_id', true)::uuid));

-- 6.8 GATE PASSES (owner + guardian of wards + staff approvers)
DROP POLICY IF EXISTS passes_select_own ON location_passes;
CREATE POLICY passes_select_own ON location_passes FOR SELECT TO authenticated
  USING (user_id = current_setting('app.current_user_id', true)::uuid OR user_id = ANY(get_guardian_wards(current_setting('app.current_user_id', true)::uuid)));
DROP POLICY IF EXISTS passes_select_staff ON location_passes;
CREATE POLICY passes_select_staff ON location_passes FOR SELECT TO authenticated
  USING (is_admin(current_setting('app.current_user_id', true)::uuid) OR is_warden(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS passes_insert_own ON location_passes;
CREATE POLICY passes_insert_own ON location_passes FOR INSERT TO authenticated WITH CHECK (
  user_id = current_setting('app.current_user_id', true)::uuid OR user_id = ANY(get_guardian_wards(current_setting('app.current_user_id', true)::uuid)) OR is_admin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS passes_update_approvers ON location_passes;
CREATE POLICY passes_update_approvers ON location_passes FOR UPDATE TO authenticated USING (
  is_admin(current_setting('app.current_user_id', true)::uuid) OR is_warden(current_setting('app.current_user_id', true)::uuid))
  WITH CHECK (is_admin(current_setting('app.current_user_id', true)::uuid) OR is_warden(current_setting('app.current_user_id', true)::uuid));

-- 6.9 ALERTS (admin; operators own location)
DROP POLICY IF EXISTS alerts_select_admin ON alerts;
CREATE POLICY alerts_select_admin ON alerts FOR SELECT TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid));

DROP POLICY IF EXISTS alerts_select_op ON alerts;
CREATE POLICY alerts_select_op   ON alerts FOR SELECT TO authenticated
  USING (is_operator(current_setting('app.current_user_id', true)::uuid) AND (location_id = (SELECT location_id FROM users WHERE id = current_setting('app.current_user_id', true)::uuid) OR location_id IS NULL));
DROP POLICY IF EXISTS alerts_resolve_admin ON alerts;
CREATE POLICY alerts_resolve_admin ON alerts FOR UPDATE TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid)) WITH CHECK (is_admin(current_setting('app.current_user_id', true)::uuid));

-- 6.10 AUDIT LOGS (READ = sysadmin/admin)
DROP POLICY IF EXISTS audit_select_sysadmin ON audit_logs;
CREATE POLICY audit_select_sysadmin ON audit_logs FOR SELECT TO authenticated
  USING (is_sysadmin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS audit_select_admin ON audit_logs;
CREATE POLICY audit_select_admin ON audit_logs FOR SELECT TO authenticated
  USING (is_admin(current_setting('app.current_user_id', true)::uuid));

-- 6.11 MONITORING + BACKUPS (admin only)
DROP POLICY IF EXISTS metrics_select_admin ON api_metrics;
CREATE POLICY metrics_select_admin  ON api_metrics FOR SELECT TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS sysalerts_all_admin ON system_alerts;
CREATE POLICY sysalerts_all_admin   ON system_alerts FOR ALL TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid)) WITH CHECK (is_admin(current_setting('app.current_user_id', true)::uuid));
DROP POLICY IF EXISTS backups_all_admin ON backups;
CREATE POLICY backups_all_admin     ON backups FOR ALL TO authenticated USING (is_admin(current_setting('app.current_user_id', true)::uuid)) WITH CHECK (is_admin(current_setting('app.current_user_id', true)::uuid));

-- 6.12 NOTIFICATIONS
DROP POLICY IF EXISTS notif_select_own ON notifications;
CREATE POLICY notif_select_own ON notifications FOR SELECT TO authenticated
  USING (recipient_id = current_setting('app.current_user_id', true)::uuid::TEXT OR recipient_type = 'all');
DROP POLICY IF EXISTS notif_update_own ON notifications;
CREATE POLICY notif_update_own ON notifications FOR UPDATE TO authenticated
  USING (recipient_id = current_setting('app.current_user_id', true)::uuid::TEXT) WITH CHECK (recipient_id = current_setting('app.current_user_id', true)::uuid::TEXT);
DROP POLICY IF EXISTS prefs_select_own ON notification_preferences;
CREATE POLICY prefs_select_own ON notification_preferences FOR SELECT TO authenticated USING (user_id = current_setting('app.current_user_id', true)::uuid::TEXT);
DROP POLICY IF EXISTS prefs_update_own ON notification_preferences;
CREATE POLICY prefs_update_own ON notification_preferences FOR UPDATE TO authenticated
  USING (user_id = current_setting('app.current_user_id', true)::uuid::TEXT) WITH CHECK (user_id = current_setting('app.current_user_id', true)::uuid::TEXT);
DROP POLICY IF EXISTS queues_service ON notification_push_queue;
CREATE POLICY queues_service ON notification_push_queue FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS smsq_service ON notification_sms_queue;
CREATE POLICY smsq_service   ON notification_sms_queue FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS emailq_service ON notification_email_queue;
CREATE POLICY emailq_service ON notification_email_queue FOR ALL TO service_role USING (true) WITH CHECK (true);
-- ============================================================================
-- SECTION 7: INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_locations_active ON locations(is_active);
CREATE INDEX IF NOT EXISTS idx_users_unique_id ON users(unique_id);
CREATE INDEX IF NOT EXISTS idx_users_handle ON users(handle);
CREATE INDEX IF NOT EXISTS idx_users_email  ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_login_identifier ON users(login_identifier);
CREATE INDEX IF NOT EXISTS idx_users_role   ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_location_id ON users(location_id);
CREATE INDEX IF NOT EXISTS idx_users_name ON users USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_sdetails_roll ON student_details(roll);
CREATE INDEX IF NOT EXISTS idx_sdetails_guardian ON student_details(guardian_id);
CREATE INDEX IF NOT EXISTS idx_sdetails_hostel_block ON student_details(hostel_block);
CREATE INDEX IF NOT EXISTS idx_edetails_employee_id ON employee_details(employee_id);
CREATE INDEX IF NOT EXISTS idx_vlogs_user_id ON visitor_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_vlogs_status ON visitor_logs(status);
CREATE INDEX IF NOT EXISTS idx_mlogs_timestamp ON movement_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_mlogs_direction ON movement_logs(direction);
CREATE INDEX IF NOT EXISTS idx_mlogs_location_id ON movement_logs(location_id);
CREATE INDEX IF NOT EXISTS idx_mlogs_location_name ON movement_logs(location_name);
CREATE INDEX IF NOT EXISTS idx_mlogs_operator_id ON movement_logs(operator_id);
CREATE INDEX IF NOT EXISTS idx_mlogs_user_id ON movement_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_daily_stats_date ON daily_stats(date);
CREATE INDEX IF NOT EXISTS idx_gpasses_user_id ON location_passes(user_id);
CREATE INDEX IF NOT EXISTS idx_gpasses_final_status ON location_passes(final_status);
CREATE INDEX IF NOT EXISTS idx_gpasses_requested_at ON location_passes(requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_occ_last_gate ON campus_occupancy(last_location_id);
CREATE INDEX IF NOT EXISTS idx_occ_status ON campus_occupancy(current_status);
CREATE INDEX IF NOT EXISTS idx_alerts_timestamp ON alerts(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_resolved ON alerts(resolved);
CREATE INDEX IF NOT EXISTS idx_notif_recipient ON notifications(recipient_id, recipient_type);
CREATE INDEX IF NOT EXISTS idx_notif_read_at ON notifications(read_at);
CREATE INDEX IF NOT EXISTS idx_notif_created ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pushq_status ON notification_push_queue(status);
CREATE INDEX IF NOT EXISTS idx_smsq_status ON notification_sms_queue(status);
CREATE INDEX IF NOT EXISTS idx_emailq_status ON notification_email_queue(status);
CREATE INDEX IF NOT EXISTS idx_audit_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_apimetrics_path ON api_metrics(path);
CREATE INDEX IF NOT EXISTS idx_apimetrics_timestamp ON api_metrics(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_apimetrics_status_code ON api_metrics(status_code);
CREATE INDEX IF NOT EXISTS idx_sysalerts_severity ON system_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_sysalerts_resolved ON system_alerts(resolved);

-- Composite performance indexes for movement_logs and daily_stats
CREATE INDEX IF NOT EXISTS idx_mlogs_user_timestamp ON movement_logs(user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_mlogs_gate_timestamp ON movement_logs(location_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_mlogs_timestamp_direction ON movement_logs(timestamp DESC, direction);
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_stats_date_gate ON daily_stats(date, location_id);
CREATE INDEX IF NOT EXISTS idx_daily_stats_gate_date ON daily_stats(location_id, date DESC);

-- ============================================================================
-- SECTION 8: SEED DATA
-- ============================================================================
-- Locations are data-driven; no fixed location-1/2/3 ids. Seed logical campus locations.
INSERT INTO locations (location_code, name, location, type, is_active, latitude, longitude, allowed_radius_meters) VALUES
  ('MAIN',   'Main Campus Gate', 'Main Entrance',   'main',    TRUE,  18.7950, 78.9300, 200),
  ('HOSTEL', 'Hostel Gate 1',    'Boys Hostel Block A', 'hostel', TRUE,  18.7945, 78.9310, 200),
  ('BACK',   'Back Gate',        'Back Campus Entry', 'back',   TRUE,  18.7960, 78.9290, 200)
ON CONFLICT (location_code) DO UPDATE
  SET name = EXCLUDED.name, location = EXCLUDED.location,
      type = EXCLUDED.type, is_active = EXCLUDED.is_active,
      latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
      allowed_radius_meters = EXCLUDED.allowed_radius_meters;
-- ============================================================================
-- SECTION 9: DOCUMENTATION COMMENTS
-- ============================================================================
COMMENT ON TABLE users IS 'Unified identity for every person on campus; role = access level, unique_id = fixed lookup identifier';
COMMENT ON COLUMN users.role IS 'Access level: operator|admin|sysadmin|guardian|student|warden|faculty|staff|worker|visitor';
COMMENT ON COLUMN users.unique_id IS 'Fixed identifying detail (roll number, employee id, phone) used for lookup/index';
COMMENT ON TABLE student_details IS 'Optional student layer keyed by user_id; roll/year/section/hostel indexed by user';
COMMENT ON TABLE employee_details IS 'Optional employee layer for faculty/staff/worker keyed by user_id';
COMMENT ON TABLE movement_logs IS 'Every scan; every user has their own in/out trail; direction auto-derived via campus_occupancy trigger';
COMMENT ON TABLE campus_occupancy IS 'Current IN/OUT state per user - drives automatic direction toggle';
COMMENT ON TABLE location_passes IS 'Exit approval flow; request is for the user; guardian + admin approval';
COMMENT ON TABLE alerts IS 'Security/safety events at locations';
COMMENT ON TABLE audit_logs IS 'System action trail (movement/pass/user changes)';
COMMENT ON TABLE notifications IS 'In-app/push/sms/email notifications';
COMMENT ON TABLE backups IS 'Database backup metadata';
COMMENT ON COLUMN users.status IS 'Active vs suspended/locked account states';
COMMENT ON COLUMN movement_logs.direction IS 'IN or OUT - driven by campus_occupancy.current_status';
COMMENT ON COLUMN campus_occupancy.current_status IS 'IN or OUT - determines next scan direction';
COMMENT ON COLUMN location_passes.final_status IS 'PENDING|APPROVED|REJECTED|APPROVED_PARENT|APPROVED_ADMIN|COMPLETED';
COMMENT ON COLUMN location_passes.reason IS 'Exit type: Home Out|Day Out|Leave|Regular|Outing|Emergency';
COMMENT ON COLUMN student_details.student_type IS 'HM=Hostel Male|HF=Hostel Female|DM=Day Male|DF=Day Female';

-- ============================================================================
-- SECTION 10: PERMISSIONS
-- ============================================================================
GRANT USAGE ON SCHEMA public TO postgres, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO postgres, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO postgres, authenticated, service_role;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO postgres, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO postgres, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO postgres, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO postgres, authenticated, service_role;

-- ============================================================================
-- END OF CONSOLIDATED UNIFIED SCHEMA
-- ============================================================================

-- Auto-generated schema reconciliation for missing tables
CREATE TABLE IF NOT EXISTS public.announcements (
  id VARCHAR(100) PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  priority TEXT DEFAULT 'medium',
  audience TEXT DEFAULT 'all',
  scheduled_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_published BOOLEAN DEFAULT true,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_announcements_published ON public.announcements(is_published);

CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID,
  date DATE,
  time_in TIMESTAMPTZ,
  time_out TIMESTAMPTZ,
  status TEXT,
  synced BOOLEAN DEFAULT false,
  synced_at TIMESTAMPTZ,
  device_serial TEXT,
  direction TEXT,
  timestamp_utc TIMESTAMPTZ,
  timestamp_local TEXT,
  dedupe_key TEXT UNIQUE,
  verify_mode_details JSONB,
  meta JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_attendance_records_date ON public.attendance_records(date);
CREATE INDEX IF NOT EXISTS idx_attendance_dedupe ON public.attendance_records(dedupe_key);

-- 4. Compatibility view students over users + student_details
CREATE TABLE IF NOT EXISTS public.login_attempts (
  identifier TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_channel TEXT
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_locked
  ON public.login_attempts (locked_until) WHERE locked_until IS NOT NULL;

ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'login_attempts' AND policyname = 'service_role_all_login_attempts'
  ) THEN
    DROP POLICY IF EXISTS "service_role_all_login_attempts" ON public;
    CREATE POLICY "service_role_all_login_attempts" ON public.login_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.config_college_info (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT,
    short_name TEXT,
    address TEXT,
    phone TEXT,
    email TEXT,
    logo TEXT,
    accreditation TEXT,
    website TEXT,
    principal TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed default college configuration if empty
INSERT INTO public.config_college_info (name, short_name, address, email)
SELECT 'JNTU College of Engineering Jagtial', 'JNTUCEJ', 'Nachupally, Kondagattu, Jagtial, Telangana 505501', 'principaljntucej@gmail.com'
WHERE NOT EXISTS (SELECT 1 FROM public.config_college_info);

CREATE TABLE IF NOT EXISTS public.config_exit_reasons (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.config_navigation (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_code TEXT NOT NULL,
    group_label TEXT,
    href TEXT NOT NULL,
    label TEXT NOT NULL,
    icon_name TEXT,
    order_num INTEGER DEFAULT 1,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.config_pass_types (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    requires_approval BOOLEAN DEFAULT false,
    approval_flow TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.config_roles (
    code TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    permissions JSONB,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.data_compliance_logs (
    id VARCHAR(50) PRIMARY KEY,
    action TEXT NOT NULL,
    details TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  numeric_code TEXT UNIQUE,
  short_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  theme TEXT NOT NULL,
  comment TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON public.feedback(created_at DESC);

CREATE TABLE IF NOT EXISTS public.location_holidays (
  id TEXT PRIMARY KEY,
  name TEXT,
  date TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_location_holidays_date ON public.location_holidays(date);

CREATE TABLE IF NOT EXISTS public.location_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID REFERENCES locations(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL,
  open_time TIME NOT NULL,
  close_time TIME NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_location_schedules_location_id ON public.location_schedules(location_id);

CREATE TABLE IF NOT EXISTS public.integration_configs (
  id VARCHAR(100) PRIMARY KEY,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  enabled BOOLEAN DEFAULT true,
  config JSONB DEFAULT '{}'::jsonb,
  status TEXT DEFAULT 'disconnected',
  last_sync TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.integration_logs (
  id VARCHAR(100) PRIMARY KEY,
  integration_id VARCHAR(100) REFERENCES integration_configs(id) ON DELETE CASCADE,
  action TEXT,
  status TEXT,
  details JSONB,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_integration_logs_integration_id ON public.integration_logs(integration_id);

CREATE TABLE IF NOT EXISTS public.job_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id VARCHAR(100) NOT NULL,
    status TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    records_affected INTEGER,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lms_attendance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT DEFAULT 'default_course',
  status TEXT,
  synced_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lms_config (
  id VARCHAR(50) PRIMARY KEY DEFAULT 'default',
  platform TEXT DEFAULT 'moodle',
  api_url TEXT,
  wstoken TEXT,
  api_key_encrypted TEXT,
  client_id TEXT,
  client_secret TEXT,
  sync_schedule TEXT DEFAULT 'daily_02:00',
  auto_push_attendance BOOLEAN DEFAULT true,
  last_synced_at TIMESTAMPTZ DEFAULT NOW(),
  status TEXT DEFAULT 'connected',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lockdown_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  student_id UUID REFERENCES users(id) ON DELETE CASCADE,
  pass_type TEXT,
  reason TEXT,
  status TEXT DEFAULT 'pending',
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.retention_policies (
    id VARCHAR(50) PRIMARY KEY,
    data_category TEXT NOT NULL,
    retention_days INTEGER NOT NULL,
    auto_delete BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.role_change_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID REFERENCES users(id) ON DELETE CASCADE,
  target_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  requested_role TEXT,
  new_role TEXT,
  reason TEXT,
  status TEXT DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_role_change_requests_status ON public.role_change_requests(status);

CREATE TABLE IF NOT EXISTS public.saved_report_definitions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  query_json JSONB DEFAULT '{}'::jsonb,
  schedule_cron TEXT,
  recipients JSONB DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'active',
  created_by TEXT,
  last_run TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id UUID REFERENCES users(id) ON DELETE CASCADE,
  location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
  direction TEXT CHECK (direction IN ('in', 'out', 'entry', 'exit')),
  status TEXT,
  scan_time TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.scheduled_jobs (
    id VARCHAR(100) PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    cron_expression TEXT,
    enabled BOOLEAN DEFAULT true,
    last_run TIMESTAMPTZ,
    next_run TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.security_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  location_id UUID REFERENCES locations(id) ON DELETE SET NULL,
  severity TEXT CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  message TEXT,
  status TEXT DEFAULT 'open',
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2.x DUTY / SHIFT ROSTER
-- `shifts` is the recurring duty pattern for a person at a location (security,
-- caretaker, warden, worker). One row = "person P works location G on weekday W
-- from start to end". `shift_instances` is the materialized schedule: concrete
-- dated occurrences generated from the pattern, so a supervisor/principal can
-- answer "who is on duty at location G at time T?". Both are null-tolerant and
-- read via /api/admin/people/:id.
CREATE TABLE IF NOT EXISTS public.shifts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  location_id      UUID REFERENCES locations(id) ON DELETE SET NULL,
  role_label   TEXT,               -- e.g. 'gate_guard', 'caretaker', 'hostel_warden'
  weekday      INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0=Sun .. 6=Sat
  start_time   TIME NOT NULL DEFAULT '08:00',
  end_time     TIME NOT NULL DEFAULT '16:00',
  notes        TEXT,
  enabled      BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shifts_user ON public.shifts(user_id);
CREATE INDEX IF NOT EXISTS idx_shifts_gate ON public.shifts(location_id);
CREATE INDEX IF NOT EXISTS idx_shifts_active ON public.shifts (user_id, location_id, weekday) WHERE enabled;

-- Dated, materialized shift occurrences (generated from `shifts` patterns or
-- entered ad-hoc). Lets "who is on duty now / on date D" be answered directly.
CREATE TABLE IF NOT EXISTS public.shift_instances (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id     UUID REFERENCES shifts(id) ON DELETE SET NULL,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  location_id      UUID REFERENCES locations(id) ON DELETE SET NULL,
  shift_date   DATE NOT NULL,
  starts_at    TIMESTAMPTZ NOT NULL,
  ends_at      TIMESTAMPTZ NOT NULL,
  status       TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','in_progress','completed','missed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shift_instances_user_date ON public.shift_instances(user_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_shift_instances_gate_date ON public.shift_instances(location_id, shift_date);
CREATE INDEX IF NOT EXISTS idx_shift_instances_window ON public.shift_instances (starts_at, ends_at);

CREATE TABLE IF NOT EXISTS public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash VARCHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ DEFAULT NOW(),
  ip_address VARCHAR(45),
  user_agent TEXT,
  revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_refresh_hash ON public.sessions(refresh_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_active_user ON public.sessions (user_id) WHERE revoked_at IS NULL;

CREATE OR REPLACE VIEW public.system_config AS
SELECT id AS key, value, value AS data, updated_at
FROM public.system_settings;

CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_token_hash ON public.password_reset_tokens(token_hash);

CREATE TABLE IF NOT EXISTS public.visitor_pre_registrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  purpose TEXT,
  visit_date DATE,
  visit_time TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_announcement_dismissals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  announcement_id VARCHAR(100) NOT NULL,
  dismissed_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  challenge TEXT NOT NULL,
  type TEXT,
  data JSONB DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sustainability_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_date DATE NOT NULL DEFAULT CURRENT_DATE,
  paperless_passes_count INTEGER DEFAULT 0,
  carbon_saved_kg NUMERIC(10,2) DEFAULT 0.0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.onboarding_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  step TEXT NOT NULL,
  completed BOOLEAN DEFAULT false,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- 4. Compatibility view students over users + student_details
-- 2026-11-03: migration 20261030000005 re-created this view with additional
-- columns (father_name, landline_number, dob, current_entry_type, course,
-- branch, semester, regulation, deleted_at). CREATE OR REPLACE cannot
-- remove or rename columns, so drop and re-create to keep schema.sql
-- idempotent with the post-migration schema.
DROP VIEW IF EXISTS public.students;
CREATE VIEW public.students AS
SELECT
  u.id                          AS id,
  u.unique_id                   AS roll,
  u.name                        AS name,
  u.department_id               AS department,
  COALESCE(sd.year, 1)          AS year,
  COALESCE(sd.section, 'A')     AS section,
  COALESCE(sd.batch, '')        AS batch,
  u.photo_url                   AS photo,
  u.email                       AS email,
  u.phone                       AS phone,
  NULL::TEXT                    AS father_name,
  NULL::TEXT                    AS landline_number,
  NULL::DATE                    AS dob,
  NULL::TEXT                    AS parent_name,
  NULL::TEXT                    AS parent_phone,
  sd.guardian_id                AS parent_id,
  u.qr_code                     AS qr_code,
  NULL::TIMESTAMPTZ             AS id_valid_until,
  u.status                      AS status,
  sd.student_type               AS student_type,
  NULL::TEXT                    AS current_entry_type,
  sd.gender                     AS gender,
  sd.hostel_block               AS hostel_block,
  sd.room_number                AS room_number,
  sd.hostel_curfew_time         AS hostel_curfew_time,
  sd.warden_id                  AS warden_id,
  NULL::TEXT                    AS course,
  NULL::TEXT                    AS branch,
  NULL::TEXT                    AS semester,
  NULL::TEXT                    AS regulation,
  u.deleted_at                  AS deleted_at
FROM users u
LEFT JOIN student_details sd ON sd.user_id = u.id
WHERE u.role = 'student';



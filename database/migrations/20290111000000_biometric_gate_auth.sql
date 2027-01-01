-- ============================================================================
-- CEJOS Biometric Gate Authentication — PROPOSAL ONLY
-- ============================================================================
-- This migration is a reviewed proposal. It has NOT been applied to any
-- environment by the implementation that added it. Apply only through the
-- normal migration pipeline with a backup and explicit approval.
--
-- Design boundaries:
--   * Dedicated `biometric` schema. Existing RFID/Gate Monitor tables,
--     triggers, roles and policies are not altered.
--   * `canonical_gate_id` is a logical link to the existing gate/location
--     identifier. No FK is declared so this module does not depend on the
--     Gate Monitor schema's evolution.
--   * Canonical user identity is `public.users(id)`. No duplicated user table.
--   * No raw biometric templates, images, embeddings or vendor secrets are
--     stored: enrollments store an opaque reference hash, devices store a
--     salted secret hash, events store a payload hash and redacted metadata.
--   * Event/decision/health/audit history is append-only (triggers reject
--     UPDATE/DELETE/TRUNCATE). Device/command/enrollment rows are mutable.
--   * All timestamps are TIMESTAMPTZ (UTC).
-- ============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS biometric;

COMMENT ON SCHEMA biometric IS
  'Hardware-independent biometric gate authentication. Isolated from RFID / Gate Monitor schema.';

-- ----------------------------------------------------------------------------
-- Append-only guard
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION biometric.reject_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'biometric.% is append-only; % is not permitted', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$;

-- ----------------------------------------------------------------------------
-- Biometric gates (configuration only; does not own physical gate hardware)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.gates (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gate_code           TEXT NOT NULL UNIQUE,
  name                TEXT NOT NULL,
  canonical_gate_id   UUID,
  controller_type     TEXT NOT NULL DEFAULT 'manual'
                      CHECK (controller_type IN ('manual', 'simulated')),
  required_confidence NUMERIC(4, 3) NOT NULL DEFAULT 0.850
                      CHECK (required_confidence >= 0 AND required_confidence <= 1),
  allow_directions    TEXT[] NOT NULL DEFAULT ARRAY['IN', 'OUT']::TEXT[],
  review_required     BOOLEAN NOT NULL DEFAULT FALSE,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  policy              JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_by          UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT biometric_gates_allow_directions_known
    CHECK (allow_directions <@ ARRAY['IN', 'OUT', 'UNKNOWN']::TEXT[])
);

CREATE INDEX IF NOT EXISTS idx_biometric_gates_canonical
  ON biometric.gates (canonical_gate_id) WHERE canonical_gate_id IS NOT NULL;

COMMENT ON COLUMN biometric.gates.canonical_gate_id IS
  'Optional logical link to the existing CEJOS gate/location UUID. No FK to preserve module isolation.';
COMMENT ON COLUMN biometric.gates.controller_type IS
  'manual = queues commands for an operator/gateway; simulated = in-process test adapter. Neither claims physical barrier state.';

-- ----------------------------------------------------------------------------
-- Devices: hardware terminal / gateway identity + per-device credentials
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.devices (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_code         TEXT NOT NULL UNIQUE
                      CHECK (device_code ~ '^[A-Za-z0-9._:-]{3,80}$'),
  name                TEXT NOT NULL,
  vendor              TEXT,
  model               TEXT,
  serial_number       TEXT,
  firmware_version    TEXT,
  gate_id             UUID REFERENCES biometric.gates(id) ON DELETE SET NULL,
  status              TEXT NOT NULL DEFAULT 'PENDING'
                      CHECK (status IN ('PENDING', 'ACTIVE', 'DISABLED', 'REVOKED')),
  credential_salt     TEXT NOT NULL,
  credential_hash     TEXT NOT NULL,
  credential_secret_ciphertext TEXT NOT NULL,
  credential_rotated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at        TIMESTAMPTZ,
  metadata            JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_by          UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_biometric_devices_gate
  ON biometric.devices (gate_id);
CREATE INDEX IF NOT EXISTS idx_biometric_devices_status
  ON biometric.devices (status);
CREATE INDEX IF NOT EXISTS idx_biometric_devices_last_seen
  ON biometric.devices (last_seen_at DESC NULLS LAST);

COMMENT ON COLUMN biometric.devices.credential_hash IS
  'Salted scrypt hash of the per-device secret, used as an integrity check after decryption. The secret is returned once at provisioning and never stored in plaintext.';
COMMENT ON COLUMN biometric.devices.credential_secret_ciphertext IS
  'AES-256-GCM ciphertext of the per-device HMAC secret under the server-held BIOMETRIC_CREDENTIAL_ENCRYPTION_KEY. Required for server-side HMAC verification; never returned by read APIs.';

-- Per-device request nonces for replay protection. Rows are short-lived and
-- mutable only by the server's retention cleanup; the uniqueness key prevents
-- a captured signed request from being accepted twice.
CREATE TABLE IF NOT EXISTS biometric.device_nonces (
  device_id   UUID NOT NULL REFERENCES biometric.devices(id) ON DELETE CASCADE,
  nonce       TEXT NOT NULL CHECK (nonce ~ '^[A-Za-z0-9._:-]{8,128}$'),
  seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at  TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (device_id, nonce)
);

CREATE INDEX IF NOT EXISTS idx_biometric_device_nonces_expiry
  ON biometric.device_nonces (expires_at);

-- ----------------------------------------------------------------------------
-- Enrollments: binds an opaque credential reference to a canonical CEJOS user
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.enrollments (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  gate_id                   UUID REFERENCES biometric.gates(id) ON DELETE SET NULL,
  credential_type           TEXT NOT NULL
                            CHECK (credential_type IN ('FINGERPRINT', 'FACE', 'PALM', 'IRIS')),
  credential_reference_hash TEXT NOT NULL UNIQUE
                            CHECK (credential_reference_hash ~ '^[a-f0-9]{64}$'),
  status                    TEXT NOT NULL DEFAULT 'ACTIVE'
                            CHECK (status IN ('ACTIVE', 'SUSPENDED', 'REVOKED', 'EXPIRED')),
  enrolled_by               UUID REFERENCES public.users(id) ON DELETE SET NULL,
  enrolled_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at                TIMESTAMPTZ,
  revoked_at                TIMESTAMPTZ,
  revoked_by                UUID REFERENCES public.users(id) ON DELETE SET NULL,
  revoke_reason             TEXT,
  metadata                  JSONB NOT NULL DEFAULT '{}'::JSONB,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_biometric_enrollments_user
  ON biometric.enrollments (user_id, status);
CREATE INDEX IF NOT EXISTS idx_biometric_enrollments_gate
  ON biometric.enrollments (gate_id, status);
CREATE INDEX IF NOT EXISTS idx_biometric_enrollments_expiry
  ON biometric.enrollments (expires_at) WHERE expires_at IS NOT NULL;

COMMENT ON COLUMN biometric.enrollments.credential_reference_hash IS
  'SHA-256 of the opaque vendor/terminal credential reference. Raw biometric templates are never accepted or stored.';

-- ----------------------------------------------------------------------------
-- Events: immutable device observations (idempotent on event_id + vendor ref)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.events (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id                  TEXT NOT NULL UNIQUE,
  device_id                 UUID NOT NULL REFERENCES biometric.devices(id) ON DELETE RESTRICT,
  gate_id                   UUID NOT NULL REFERENCES biometric.gates(id) ON DELETE RESTRICT,
  vendor_event_reference    TEXT NOT NULL,
  event_type                TEXT NOT NULL
                            CHECK (event_type IN ('VERIFICATION', 'HEARTBEAT', 'CONTROLLER_ACK', 'TAMPER', 'DOOR_STATE')),
  verification_result       TEXT
                            CHECK (verification_result IN ('MATCH', 'NO_MATCH', 'ERROR')),
  credential_type           TEXT
                            CHECK (credential_type IN ('FINGERPRINT', 'FACE', 'PALM', 'IRIS')),
  credential_reference_hash TEXT CHECK (
    credential_reference_hash IS NULL OR credential_reference_hash ~ '^[a-f0-9]{64}$'
  ),
  confidence                NUMERIC(4, 3)
                            CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  direction                 TEXT CHECK (direction IN ('IN', 'OUT', 'UNKNOWN')),
  sequence_number           BIGINT CHECK (sequence_number IS NULL OR sequence_number >= 0),
  payload_hash              TEXT NOT NULL CHECK (payload_hash ~ '^[a-f0-9]{64}$'),
  captured_at               TIMESTAMPTZ NOT NULL,
  received_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata                  JSONB NOT NULL DEFAULT '{}'::JSONB,
  CONSTRAINT biometric_events_vendor_ref_unique UNIQUE (device_id, vendor_event_reference),
  CONSTRAINT biometric_events_event_id_format CHECK (event_id ~ '^[A-Za-z0-9._:-]{8,128}$')
);

CREATE INDEX IF NOT EXISTS idx_biometric_events_device_time
  ON biometric.events (device_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometric_events_gate_time
  ON biometric.events (gate_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometric_events_received
  ON biometric.events (received_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometric_events_captured
  ON biometric.events (captured_at DESC);

DROP TRIGGER IF EXISTS trg_biometric_events_append_only ON biometric.events;
CREATE TRIGGER trg_biometric_events_append_only
  BEFORE UPDATE OR DELETE ON biometric.events
  FOR EACH ROW EXECUTE FUNCTION biometric.reject_mutation();

DROP TRIGGER IF EXISTS trg_biometric_events_no_truncate ON biometric.events;
CREATE TRIGGER trg_biometric_events_no_truncate
  BEFORE TRUNCATE ON biometric.events
  FOR EACH STATEMENT EXECUTE FUNCTION biometric.reject_mutation();

-- ----------------------------------------------------------------------------
-- Decisions: immutable server-side authorization outcome (one per event)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.decisions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         UUID NOT NULL UNIQUE REFERENCES biometric.events(id) ON DELETE RESTRICT,
  outcome          TEXT NOT NULL CHECK (outcome IN ('AUTHORIZED', 'DENIED', 'REVIEW')),
  reason_code      TEXT NOT NULL,
  reason_detail    TEXT,
  authority        TEXT NOT NULL DEFAULT 'SERVER_POLICY' CHECK (authority = 'SERVER_POLICY'),
  policy_snapshot  JSONB NOT NULL DEFAULT '{}'::JSONB,
  decided_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  latency_ms       INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  metadata         JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE INDEX IF NOT EXISTS idx_biometric_decisions_outcome_time
  ON biometric.decisions (outcome, decided_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometric_decisions_decided
  ON biometric.decisions (decided_at DESC);

DROP TRIGGER IF EXISTS trg_biometric_decisions_append_only ON biometric.decisions;
CREATE TRIGGER trg_biometric_decisions_append_only
  BEFORE UPDATE OR DELETE ON biometric.decisions
  FOR EACH ROW EXECUTE FUNCTION biometric.reject_mutation();

DROP TRIGGER IF EXISTS trg_biometric_decisions_no_truncate ON biometric.decisions;
CREATE TRIGGER trg_biometric_decisions_no_truncate
  BEFORE TRUNCATE ON biometric.decisions
  FOR EACH STATEMENT EXECUTE FUNCTION biometric.reject_mutation();

-- ----------------------------------------------------------------------------
-- Controller commands: durable outbox for gate controllers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.controller_commands (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  decision_id     UUID NOT NULL UNIQUE REFERENCES biometric.decisions(id) ON DELETE RESTRICT,
  gate_id         UUID NOT NULL REFERENCES biometric.gates(id) ON DELETE RESTRICT,
  device_id       UUID REFERENCES biometric.devices(id) ON DELETE SET NULL,
  command_type    TEXT NOT NULL DEFAULT 'UNLOCK'
                  CHECK (command_type IN ('UNLOCK', 'DENY', 'STATUS')),
  status          TEXT NOT NULL DEFAULT 'QUEUED'
                  CHECK (status IN ('QUEUED', 'SENT', 'ACKNOWLEDGED', 'FAILED', 'REJECTED', 'EXPIRED')),
  idempotency_key TEXT NOT NULL UNIQUE,
  attempt_count   INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  payload         JSONB NOT NULL DEFAULT '{}'::JSONB,
  physical_proof  BOOLEAN NOT NULL DEFAULT FALSE,
  requested_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at         TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  failed_at       TIMESTAMPTZ,
  error_code      TEXT,
  error_message   TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}'::JSONB
);

CREATE INDEX IF NOT EXISTS idx_biometric_commands_gate_status
  ON biometric.controller_commands (gate_id, status, requested_at);
CREATE INDEX IF NOT EXISTS idx_biometric_commands_status
  ON biometric.controller_commands (status, requested_at);

COMMENT ON COLUMN biometric.controller_commands.physical_proof IS
  'False unless an adapter supplies hardware-confirmed evidence. A queued/acknowledged command is not proof the barrier opened.';

-- ----------------------------------------------------------------------------
-- Device health: append-only heartbeat/telemetry snapshots
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.device_health (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id      UUID NOT NULL REFERENCES biometric.devices(id) ON DELETE RESTRICT,
  reported_at    TIMESTAMPTZ NOT NULL,
  received_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status         TEXT NOT NULL CHECK (status IN ('ONLINE', 'DEGRADED', 'OFFLINE', 'ERROR')),
  latency_ms     INTEGER CHECK (latency_ms IS NULL OR latency_ms >= 0),
  uptime_seconds BIGINT CHECK (uptime_seconds IS NULL OR uptime_seconds >= 0),
  queue_depth    INTEGER CHECK (queue_depth IS NULL OR queue_depth >= 0),
  firmware_version TEXT,
  metrics        JSONB NOT NULL DEFAULT '{}'::JSONB,
  message        TEXT
);

CREATE INDEX IF NOT EXISTS idx_biometric_health_device_time
  ON biometric.device_health (device_id, reported_at DESC);

DROP TRIGGER IF EXISTS trg_biometric_health_append_only ON biometric.device_health;
CREATE TRIGGER trg_biometric_health_append_only
  BEFORE UPDATE OR DELETE ON biometric.device_health
  FOR EACH ROW EXECUTE FUNCTION biometric.reject_mutation();

-- ----------------------------------------------------------------------------
-- Module audit log: append-only (separate from existing public.audit_logs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS biometric.audit_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type  TEXT NOT NULL CHECK (actor_type IN ('USER', 'DEVICE', 'SYSTEM')),
  actor_id    TEXT,
  action      TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id   TEXT,
  details     JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_biometric_audit_time
  ON biometric.audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_biometric_audit_entity
  ON biometric.audit_log (entity_type, entity_id);

DROP TRIGGER IF EXISTS trg_biometric_audit_append_only ON biometric.audit_log;
CREATE TRIGGER trg_biometric_audit_append_only
  BEFORE UPDATE OR DELETE ON biometric.audit_log
  FOR EACH ROW EXECUTE FUNCTION biometric.reject_mutation();

-- ----------------------------------------------------------------------------
-- Row-level security + least-privilege grants
-- ----------------------------------------------------------------------------
ALTER TABLE biometric.gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.controller_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.device_health ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE biometric.device_nonces ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA biometric FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gate_app') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA biometric TO gate_app';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON biometric.gates, biometric.devices, biometric.enrollments, biometric.controller_commands TO gate_app';
    EXECUTE 'GRANT SELECT, INSERT, DELETE ON biometric.device_nonces TO gate_app';
    EXECUTE 'GRANT SELECT, INSERT ON biometric.events, biometric.decisions, biometric.device_health, biometric.audit_log TO gate_app';

    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_gates ON biometric.gates';
    EXECUTE 'CREATE POLICY biometric_gate_app_gates ON biometric.gates FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_devices ON biometric.devices';
    EXECUTE 'CREATE POLICY biometric_gate_app_devices ON biometric.devices FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_enrollments ON biometric.enrollments';
    EXECUTE 'CREATE POLICY biometric_gate_app_enrollments ON biometric.enrollments FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_events ON biometric.events';
    EXECUTE 'CREATE POLICY biometric_gate_app_events ON biometric.events FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_decisions ON biometric.decisions';
    EXECUTE 'CREATE POLICY biometric_gate_app_decisions ON biometric.decisions FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_commands ON biometric.controller_commands';
    EXECUTE 'CREATE POLICY biometric_gate_app_commands ON biometric.controller_commands FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_health ON biometric.device_health';
    EXECUTE 'CREATE POLICY biometric_gate_app_health ON biometric.device_health FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_audit ON biometric.audit_log';
    EXECUTE 'CREATE POLICY biometric_gate_app_audit ON biometric.audit_log FOR ALL TO gate_app USING (true) WITH CHECK (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_gate_app_nonces ON biometric.device_nonces';
    EXECUTE 'CREATE POLICY biometric_gate_app_nonces ON biometric.device_nonces FOR ALL TO gate_app USING (true) WITH CHECK (true)';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA biometric TO service_role';
    EXECUTE 'GRANT SELECT ON ALL TABLES IN SCHEMA biometric TO service_role';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.gates';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.gates FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.devices';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.devices FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.enrollments';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.enrollments FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.events';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.events FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.decisions';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.decisions FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.controller_commands';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.controller_commands FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.device_health';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.device_health FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.audit_log';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.audit_log FOR SELECT TO service_role USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS biometric_service_role_read ON biometric.device_nonces';
    EXECUTE 'CREATE POLICY biometric_service_role_read ON biometric.device_nonces FOR SELECT TO service_role USING (true)';
  END IF;

  -- No direct grants to authenticated/anon: all browser access is mediated
  -- by server routes that enforce RBAC, CSRF and canonical response shaping.
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA biometric FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA biometric FROM anon';
  END IF;
END
$$;

COMMIT;

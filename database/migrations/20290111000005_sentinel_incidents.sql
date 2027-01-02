-- 20271231000003_sentinel_incidents.sql
--
-- Stage 0→2 integration foundation: give the Sentinel security surface a real
-- data source so the /sysadmin Sentinel dashboard + CEJ OS stop rendering
-- hardcoded mock incidents.
--
-- DESIGN (per 03_TARGET_ARCHITECTURE / 07_DATABASE_OWNERSHIP):
--   * Same shared Postgres instance, same schema — no new server, no new DB.
--   * Sentinel is READ-ONLY with respect to Gate Monitor operational data
--     (gate exceptions, occupancy, audit logs); it only writes to its own
--     security_incidents table.
--   * Events flow through the EXISTING domain_outbox + processed_events
--     outbox/idempotency tables (created in 20270131000056 / 20270203000000) —
--     no new broker, no new infrastructure.
--   * All DDL is IF NOT EXISTS; replay-safe.

BEGIN;

CREATE TABLE IF NOT EXISTS public.security_incidents (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id        TEXT NOT NULL DEFAULT 'cej',
    -- DETECTED_BY: 'rule:<name>' | 'manual' | 'outbox:<source>'
    detected_by      VARCHAR(128) NOT NULL,
    severity         VARCHAR(16)  NOT NULL CHECK (severity IN ('INFO','LOW','MEDIUM','HIGH','CRITICAL')),
    status           VARCHAR(16)  NOT NULL DEFAULT 'OPEN'
                     CHECK (status IN ('OPEN','ACKNOWLEDGED','INVESTIGATING','MITIGATED','RESOLVED','CLOSED')),
    title            VARCHAR(512) NOT NULL,
    summary          TEXT,
    -- Entity the incident is about (gate_id, user_id, host, table name …)
    source_entity    VARCHAR(256),
    source_ref       UUID,
    -- Deterministic dedupe key: (source, entity, window) so repeated rule
    -- firings for the same condition don't spam the queue.
    dedupe_key       VARCHAR(256) NOT NULL,
    evidence         JSONB NOT NULL DEFAULT '{}'::jsonb,
    first_seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    occurrence_count INT NOT NULL DEFAULT 1,
    acknowledged_by  UUID,
    acknowledged_at  TIMESTAMPTZ,
    resolved_by      UUID,
    resolved_at      TIMESTAMPTZ,
    resolution_note  TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_security_incidents_status
    ON public.security_incidents (status, severity);
CREATE INDEX IF NOT EXISTS idx_security_incidents_entity
    ON public.security_incidents (source_entity, last_seen_at DESC);

-- RLS: the app role (gate_app) is the only writer; reads are role-gated at
-- the API layer (withAuthorization), consistent with every other table here.
ALTER TABLE public.security_incidents ENABLE ROW LEVEL SECURITY;
CREATE POLICY security_incidents_gate_app ON public.security_incidents
    FOR ALL TO gate_app USING (true) WITH CHECK (true);

-- Seed the initial deterministic detection-rule catalog. Each rule names the
-- query it runs against operational tables (read-only) and the severity it
-- emits when the predicate holds. The worker's Sentinel sweep (worker/jobs)
-- evaluates these against live data upserting into security_incidents.
CREATE TABLE IF NOT EXISTS public.sentinel_rules (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_key      VARCHAR(128) NOT NULL UNIQUE,
    name          VARCHAR(255) NOT NULL,
    description   TEXT,
    -- Deterministic predicate spec the sweep evaluates. Kept as JSON so new
    -- rules can be added by seed/migration without schema changes.
    spec          JSONB NOT NULL DEFAULT '{}'::jsonb,
    severity      VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
    dedupe_window_minutes INT NOT NULL DEFAULT 60,
    active        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Initial rule set (replay-safe ON CONFLICT DO NOTHING).
INSERT INTO public.sentinel_rules (rule_key, name, description, spec, severity, dedupe_window_minutes) VALUES
  ('gate.exception.burst',
   'Gate exception burst',
   'More than N operator/supervisor exception decisions of the same event_type at one gate inside the window.',
   '{"source":"gate_exceptions","group_by":["gate_id","event_type"],"threshold":10,"window_minutes":30}'::jsonb,
   'MEDIUM', 30),
  ('gate.device.fault',
   'Gate device fault',
   'A gate device reports FAULT state or a stale heartbeat beyond the grace period.',
   '{"source":"gate_devices","fault_states":["FAULT","OFFLINE"],"heartbeat_grace_minutes":10}'::jsonb,
   'HIGH', 15),
  ('occupancy.surge',
   'Campus occupancy surge',
   'Live campus occupancy exceeds the configured capacity threshold.',
   '{"source":"campus_occupancy","threshold_ratio":0.9,"window_minutes":15}'::jsonb,
   'MEDIUM', 15),
  ('auth.login.attempts',
   'Excessive login attempts',
   'Login attempt volume for a single user exceeds the brute-force threshold.',
   '{"source":"login_attempts","threshold":10,"window_minutes":5}'::jsonb,
   'HIGH', 5),
  ('audit.privileged.write',
   'Privileged data write',
   'An audit-logged privileged mutation (role change, RLS policy change, bulk delete) outside the expected maintenance window.',
   '{"source":"audit_logs","actions":["role_change","rls_policy","bulk_delete"]}'::jsonb,
   'CRITICAL', 10)
ON CONFLICT (rule_key) DO NOTHING;

COMMIT;

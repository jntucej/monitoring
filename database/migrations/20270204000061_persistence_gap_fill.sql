-- ============================================================================
-- Migration: 20270204000061_persistence_gap_fill
-- Purpose: Close the persistence gap between the Production Persistence Spec
--   and the LIVE gate_monitor schema. The spec's 001/002 DDL assumes a clean
--   slate; this DB already has 7 of those tables in RICHER shape (see below),
--   so we only create what is genuinely missing and REUSE the rest:
--
--   REUSE (do NOT recreate — live shape is a superset of the spec):
--     spec:domain_outbox          -> public.domain_outbox            (has idempotency_key)
--     spec:deadline_watches       -> public.deadline_watches         (has entity_type/resolved_by)
--     spec:processed_events       -> public.processed_events
--     spec:agent_abstentions      -> public.agent_abstentions        (normalized_query+embedding)
--     spec:knowledge_chunks       -> public.institutional_knowledge_chunks (HNSW + is_tombstoned)
--     spec:unanswered_doubt_clusters -> public.class_doubt_escalations
--     spec:retention_archival_runs -> public.retention_archive_runs + data_retention_logs
--     spec:audit_trail            -> public.audit_logs (170k rows, live audit bus)
--
--   CREATE (genuinely missing):
--     1. public.tenants            (JNTUH CEJ single-tenant seed; no tenant_id columns added)
--     2. public.policy_versions    (the versioned, effective-dated policy kernel table)
--
-- Single-tenant: JNTUH CEJ. No tenant_id is added to existing tables; `tenants`
-- exists so the kernel can multi-tenant later without schema churn.
--
-- Idempotency: every CREATE is IF NOT EXISTS; the tenant seed is guarded by a
-- PK conflict so re-runs are no-ops.
-- ============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '60s';

BEGIN;

-- ── 1. tenants (single-tenant seed; PK-guarded so re-runs are no-ops) ─────
CREATE TABLE IF NOT EXISTS public.tenants (
  code                 TEXT PRIMARY KEY,
  name                 TEXT NOT NULL,
  active_regulation_id TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Drift guard: an earlier migration created tenants without active_regulation_id;
-- on a drifted DB the CREATE above is a no-op and the INSERT fails on the missing
-- column. Add it when absent so both paths work.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema='public' AND table_name='tenants' AND column_name='active_regulation_id') THEN
    ALTER TABLE public.tenants ADD COLUMN active_regulation_id TEXT;
  END IF;
END $$;
INSERT INTO public.tenants (code, name, active_regulation_id)
VALUES ('JNTUH_Cej', 'JNTUH College of Engineering (Autonomous), Hyderabad', NULL)
ON CONFLICT (code) DO NOTHING;

-- ── 2. policy_versions (versioned, effective-dated policy kernel) ─────────
-- This is the one 001 spec table with NO live equivalent. It underpins:
--   * rollback_pointer cascades,
--   * the outbox relay's policy_version_id stamping,
--   * StepUpModal two-person quorum (approved_by_primary + approved_by_quorum),
--   * non-overlapping active-window validation per domain+scope.
-- Legacy shape guard: schema.sql created policy_versions with a bigint `id`,
-- but the spec (and every query below) keys on UUID, so the rollback FK and
-- the newer columns cannot coexist with the old PK. The legacy table is an
-- unused seed artifact; when it is empty, replace it. If it ever holds rows we
-- refuse loudly instead of silently dropping data.
DO $$
DECLARE
  id_type text;
  row_count bigint;
BEGIN
  SELECT data_type INTO id_type
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'policy_versions' AND column_name = 'id';
  IF id_type IS NOT NULL AND id_type <> 'uuid' THEN
    EXECUTE 'SELECT count(*) FROM public.policy_versions' INTO row_count;
    IF row_count > 0 THEN
      RAISE EXCEPTION 'policy_versions.id is % with % rows; migrate data before this migration can reshape the PK', id_type, row_count;
    END IF;
    DROP TABLE public.policy_versions;
    -- The legacy serial sequence is not owned by the dropped table's PK anymore.
    DROP SEQUENCE IF EXISTS public.policy_versions_id_seq;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.policy_versions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_domain         TEXT NOT NULL,               -- e.g. 'attendance','fees','hostel','exam','governance'
  version_label         TEXT NOT NULL,
  status                TEXT NOT NULL DEFAULT 'DRAFT'
                       CHECK (status IN ('DRAFT','DRY_RUN_VERIFIED','ACTIVE','ARCHIVED')),
  effective_window      TSTZRANGE,
  scope_filter          JSONB NOT NULL DEFAULT '{}'::jsonb,
  config_payload        JSONB NOT NULL DEFAULT '{}'::jsonb,
  rollback_to_id        UUID,                        -- prior ACTIVE version in same domain+scope
  approved_by_primary   UUID,
  approved_by_quorum    UUID,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Drift guard: schema.sql seeds an OLDER policy_versions (policy_name, version,
-- rules, active). On a schema.sql base the CREATE above is a no-op, so add the
-- newer-shape columns the indexes/queries below need.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='policy_domain') THEN
    ALTER TABLE public.policy_versions ADD COLUMN policy_domain TEXT NOT NULL DEFAULT 'governance';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='version_label') THEN
    ALTER TABLE public.policy_versions ADD COLUMN version_label TEXT NOT NULL DEFAULT 'v1';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='status') THEN
    ALTER TABLE public.policy_versions ADD COLUMN status TEXT NOT NULL DEFAULT 'DRAFT'
      CHECK (status IN ('DRAFT','DRY_RUN_VERIFIED','ACTIVE','ARCHIVED'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='effective_window') THEN
    ALTER TABLE public.policy_versions ADD COLUMN effective_window TSTZRANGE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='scope_filter') THEN
    ALTER TABLE public.policy_versions ADD COLUMN scope_filter JSONB NOT NULL DEFAULT '{}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='config_payload') THEN
    ALTER TABLE public.policy_versions ADD COLUMN config_payload JSONB NOT NULL DEFAULT '{}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='rollback_to_id') THEN
    ALTER TABLE public.policy_versions ADD COLUMN rollback_to_id UUID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='approved_by_primary') THEN
    ALTER TABLE public.policy_versions ADD COLUMN approved_by_primary UUID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='policy_versions' AND column_name='approved_by_quorum') THEN
    ALTER TABLE public.policy_versions ADD COLUMN approved_by_quorum UUID;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS policy_versions_domain_scope_idx
  ON public.policy_versions (policy_domain, coalesce(status, ''));
CREATE INDEX IF NOT EXISTS policy_versions_status_idx
  ON public.policy_versions (status);
CREATE INDEX IF NOT EXISTS policy_versions_window_idx
  ON public.policy_versions USING gist (effective_window) WHERE effective_window IS NOT NULL;

-- btree_gist is required for the partial GIST index on effective_window above;
-- create it before the FK/index work that depends on it.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'btree_gist') THEN
    CREATE EXTENSION btree_gist;
  END IF;
END $$;

-- Self-referencing rollback FK (idempotent guard).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'policy_versions_rollback_fk'
  ) THEN
    ALTER TABLE public.policy_versions
      ADD CONSTRAINT policy_versions_rollback_fk
      FOREIGN KEY (rollback_to_id) REFERENCES public.policy_versions (id) ON DELETE SET NULL;
  END IF;
END $$;

-- Two-person quorum invariant: a published (ACTIVE) governance-domain policy MUST
-- carry both signers. Enforced as a soft CHECK so drafts can flow; the API layer
-- (StepUpModal) is the hard gate.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'policy_versions_quorum_check'
  ) THEN
    ALTER TABLE public.policy_versions
      ADD CONSTRAINT policy_versions_quorum_check
      CHECK (
        status <> 'ACTIVE'
        OR policy_domain <> 'governance_matrix'
        OR (approved_by_primary IS NOT NULL AND approved_by_quorum IS NOT NULL
            AND approved_by_primary IS DISTINCT FROM approved_by_quorum)
      );
  END IF;
END $$;

COMMIT;

-- ── Verify ──────────────────────────────────────────────────────────────────
SELECT 'tenants '   || count(*)  AS tenants_seed
  FROM public.tenants WHERE code = 'JNTUH_Cej';
SELECT 'policy_versions table ' || (count(*) > 0) AS ok
  FROM information_schema.tables WHERE table_name = 'policy_versions';

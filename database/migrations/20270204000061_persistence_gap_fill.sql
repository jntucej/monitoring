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

INSERT INTO public.tenants (code, name, active_regulation_id)
VALUES ('JNTUH_Cej', 'JNTUH College of Engineering (Autonomous), Hyderabad', NULL)
ON CONFLICT (code) DO NOTHING;

-- ── 2. policy_versions (versioned, effective-dated policy kernel) ─────────
-- This is the one 001 spec table with NO live equivalent. It underpins:
--   * rollback_pointer cascades,
--   * the outbox relay's policy_version_id stamping,
--   * StepUpModal two-person quorum (approved_by_primary + approved_by_quorum),
--   * non-overlapping active-window validation per domain+scope.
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

CREATE INDEX IF NOT EXISTS policy_versions_domain_scope_idx
  ON public.policy_versions (policy_domain, coalesce(status, ''));
CREATE INDEX IF NOT EXISTS policy_versions_status_idx
  ON public.policy_versions (status);
CREATE INDEX IF NOT EXISTS policy_versions_window_idx
  ON public.policy_versions USING gist (effective_window) WHERE effective_window IS NOT NULL;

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

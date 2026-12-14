-- UniversityOS Core Multi-Tenant & Autonomous Engine Schema
-- Migration: 20270203000000_universityos_core.sql

CREATE TABLE IF NOT EXISTS public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    domain VARCHAR(255),
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default JNTUHCEJ tenant.
-- Idempotency + drift guard: on this live install the `tenants` table was
-- created by a LATER migration (20270204000061_persistence_gap_fill) in a
-- single-tenant shape that has `active_regulation_id` but NOT the
-- `domain`/`settings` columns this spec-shape migration declares. The
-- `CREATE TABLE IF NOT EXISTS` above is therefore a no-op and a bare
-- INSERT (code,name,domain,settings) would fail with
-- "column domain does not exist". Only seed when the columns are actually
-- present; otherwise the single-tenant row already exists via the gap-fill
-- migration and the seed is obsolete.
DO $$
BEGIN
  IF to_regclass('public.tenants') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='tenants' AND column_name='domain')
     AND EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema='public' AND table_name='tenants' AND column_name='settings')
  THEN
    INSERT INTO public.tenants (code, name, domain, settings)
    VALUES ('jntuhcej', 'JNTUH University College of Engineering Jagtial',
            'jntuhcej.ac.in', '{"timezone": "Asia/Kolkata", "regulations": ["JJR23", "JJR27"]}'::jsonb)
    ON CONFLICT (code) DO NOTHING;
  ELSE
    RAISE NOTICE 'tenants seed skipped: table lacks domain/settings (single-tenant gap-fill shape)';
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.processed_events (
    id BIGSERIAL PRIMARY KEY,
    idempotency_key VARCHAR(128) UNIQUE NOT NULL,
    event_type VARCHAR(128) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.domain_outbox (
    id BIGSERIAL PRIMARY KEY,
    tenant_id UUID REFERENCES public.tenants(id),
    event_type VARCHAR(128) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    retry_count INT NOT NULL DEFAULT 0,
    locked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_domain_outbox_pending ON public.domain_outbox(status, created_at) WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS public.policy_versions (
    id BIGSERIAL PRIMARY KEY,
    tenant_id UUID REFERENCES public.tenants(id),
    policy_name VARCHAR(128) NOT NULL,
    version INT NOT NULL DEFAULT 1,
    rules JSONB NOT NULL DEFAULT '{}'::jsonb,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, policy_name, version)
);

CREATE TABLE IF NOT EXISTS public.agent_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES public.tenants(id),
    agent_key VARCHAR(128) NOT NULL,
    name VARCHAR(255) NOT NULL,
    version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
    manifest JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(tenant_id, agent_key)
);

CREATE TABLE IF NOT EXISTS public.autopilot_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES public.tenants(id),
    agent_key VARCHAR(128) NOT NULL,
    task_type VARCHAR(128) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'QUEUED',
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    result JSONB,
    error TEXT,
    retry_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_autopilot_tasks_status ON public.autopilot_tasks(status, created_at);

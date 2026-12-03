-- database/migrations/20270131000058_document_scanner_engine.sql
-- Document Scanner & Auto-Extractor Engine: catalog-driven keyword rules,
-- extraction batches, request packets, and context-forwarding workflows.

CREATE TABLE IF NOT EXISTS public.scan_keyword_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
    domain VARCHAR(64) NOT NULL, -- attendance, marks, gate_pass, regulation, security
    keyword_pattern VARCHAR(255) NOT NULL, -- regex or exact phrase
    target_table VARCHAR(64) NOT NULL,
    target_field VARCHAR(64) NOT NULL,
    value_type VARCHAR(32) NOT NULL DEFAULT 'STRING', -- STRING, NUMBER, DATE, BOOLEAN
    default_action VARCHAR(32) NOT NULL DEFAULT 'AUTO_REQUEST', -- AUTO_REQUEST, AUTO_APPLY
    confidence_min NUMERIC(3,2) NOT NULL DEFAULT 0.85,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.scan_extraction_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uploader_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    document_title VARCHAR(255) NOT NULL,
    file_hash VARCHAR(64) NOT NULL,
    raw_text TEXT NOT NULL,
    extracted_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW', -- PENDING_REVIEW, APPROVED, REJECTED, AUTO_APPLIED
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.scan_request_packets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID NOT NULL REFERENCES public.scan_extraction_batches(id) ON DELETE CASCADE,
    target_table VARCHAR(64) NOT NULL,
    target_field VARCHAR(64) NOT NULL,
    current_value TEXT,
    extracted_proposed_value TEXT NOT NULL,
    confidence NUMERIC(3,2) NOT NULL,
    source_quote TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL', -- PENDING_APPROVAL, APPROVED, REJECTED, FORWARDED
    assigned_approver_id UUID REFERENCES public.users(id),
    forward_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_batches_status ON public.scan_extraction_batches (status);
CREATE INDEX IF NOT EXISTS idx_scan_packets_status ON public.scan_request_packets (status);

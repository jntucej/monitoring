-- ============================================================================
-- Migration: 20270204000062_add_tenants_domain_settings.sql
-- Purpose: Apply the multi-tenant shape to the tenants table by adding domain/settings columns
-- Purpose: Enable multi-tenant capability (domain + settings) as declared in the spec
-- ============================================================================

SET lock_timeout = '5s';
SET statement_timeout = '60s';

BEGIN;

-- Add domain column (multi-tenant identifier) - nullable initially
-- Add settings column (JSONB for tenant configuration) - nullable initially
-- These additions enable the multi-tenant shape declared in spec 20270203000000
-- but were missing from the live install (20270204000061_persistence_gap_fill.sql)
-- This migration makes the multi-tenant shape functional while preserving existing data

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS domain VARCHAR(255),
  ADD COLUMN IF NOT EXISTS settings JSONB;

-- Update the seed to include the domain and settings
UPDATE public.tenants
  SET domain = 'jntuhcej.ac.in',
      settings = '{"timezone": "Asia/Kolkata", "regulations": ["JJR23", "JJR27"]}'::jsonb
  WHERE code = 'JNTUH_Cej';

-- Add NOT NULL constraints with default values (optional but good practice)
-- We'll add defaults to maintain data integrity
UPDATE public.tenants SET settings = '{}'::jsonb WHERE settings IS NULL;
ALTER TABLE public.tenants
  ALTER COLUMN domain SET NOT NULL,
  ALTER COLUMN settings SET NOT NULL;

-- Add indexes for multi-tenant lookups
CREATE INDEX IF NOT EXISTS idx_tenants_domain ON public.tenants(domain);
CREATE INDEX IF NOT EXISTS idx_tenants_code ON public.tenants(code);

COMMIT;
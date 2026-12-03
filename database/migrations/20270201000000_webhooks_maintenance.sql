-- Adds full-control tables for the sysadmin webhooks + maintenance views.
-- Idempotent (IF NOT EXISTS). Safe to re-run.

CREATE TABLE IF NOT EXISTS public.webhooks (
  id          VARCHAR(100) PRIMARY KEY,
  name        TEXT NOT NULL,
  url         TEXT NOT NULL,
  event       TEXT NOT NULL DEFAULT '*',
  secret      TEXT,
  enabled     BOOLEAN NOT NULL DEFAULT true,
  last_status TEXT,
  last_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.maintenance_windows (
  id          VARCHAR(100) PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  enabled     BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhooks_enabled ON public.webhooks(enabled);
CREATE INDEX IF NOT EXISTS idx_maintenance_windows_time ON public.maintenance_windows(starts_at, ends_at);
-- 20280617000002_admin_consent_overrides.sql
-- Privacy/consent rework: admin-level per-scope override that governs the
-- student self-service toggle.
--   admin OFF (consent_scope_override.enforced = false)
--     -> students CANNOT grant that scope (POST /api/me/consent refuses)
--   admin ON  (enforced = true / row absent)
--     -> student keeps full self-service (grant and revoke as today)
--   admin can also force-grant a scope campus-wide (override_granted = true)
--     -> student cannot revoke it while the force-grant is active.
-- Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS public.consent_scope_override (
  scope        TEXT PRIMARY KEY,
  enforced     BOOLEAN NOT NULL DEFAULT TRUE,  -- FALSE = admin switched the scope OFF for students
  force_grant  BOOLEAN NOT NULL DEFAULT FALSE, -- TRUE = admin force-granted; students can't revoke
  note         TEXT,
  updated_by   UUID,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.consent_scope_override IS
  'Admin per-scope consent override: enforced=false blocks student grant; force_grant=true blocks student revoke.';

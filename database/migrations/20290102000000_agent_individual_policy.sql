-- 20290102000000_agent_individual_policy.sql
-- Phase F §5 (Level 5): audited individual agent-access restrictions + bounded
-- exceptions. Created but NOT executed (offline constraint).
--
-- restrictions narrow a user's access (suspension, explicit restriction).
-- exceptions grant ONE capability to ONE user for a bounded period and are
-- the only user-level widening mechanism — they cannot override global,
-- institution, capability-lifecycle, or account-level constraints, and never
-- override an explicit restriction.

CREATE TABLE IF NOT EXISTS public.agent_individual_restrictions (
  user_id       uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  capability_id text,                -- NULL = all capabilities
  reason        text NOT NULL,
  authorized_by uuid NOT NULL REFERENCES public.users(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz
);

CREATE INDEX IF NOT EXISTS idx_agent_indiv_restrict_user ON public.agent_individual_restrictions(user_id);

CREATE TABLE IF NOT EXISTS public.agent_individual_exceptions (
  user_id       uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  capability_id text NOT NULL,
  expires_at    timestamptz NOT NULL,   -- bounded; enforced at policy evaluation
  authorized_by uuid NOT NULL REFERENCES public.users(id),
  reason        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_indiv_exception_user ON public.agent_individual_exceptions(user_id);
COMMENT ON TABLE public.agent_individual_exceptions IS
  'Bounded, authorized, per-user agent capability exceptions. Evaluated by the policy engine (src/lib/agent/policy-engine.ts) and enforced at the gateway; an expired or unapproved exception grants nothing.';

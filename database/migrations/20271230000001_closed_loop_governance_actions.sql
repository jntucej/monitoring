-- ============================================================================
-- Migration: 20271230000001_closed_loop_governance_actions.sql
-- Purpose: add the closed-loop governance execution tables so every
--   high-risk mutation lands in a single, quorum-tracked record that the
--   deadline sweep, the outbox relay, and the audit trail all reference.
--
-- Tables:
--   public.governance_actions      -- one row per high-risk action execution
--   public.governance_action_history -- append-only log of every state change
--
-- The governance_matrix (migration 55) defines *which* actions need quorum;
-- this migration adds the *execution record* so the API can:
--   1. open a governance_actions row (PENDING) when a Steward drafts a
--      mutation the matrix says is step_up_quorum;
--   2. require two distinct approvers (PRINCIPAL + SYSADMIN for the
--      meta-rule; the matrix's eligible_roles for everything else) to
--      move it to APPROVED;
--   3. commit the domain mutation inside a withOutboxTransaction and
--      stamp EXECUTED with the outbox_ref + audit_trail ref;
--   4. record every state transition in governance_action_history
--      (immutable) so the 1-yr hot / 8-yr R2 retention rule can archive
--      the whole lineage without rewriting history.
--
-- Replay-safe: IF NOT EXISTS + ON CONFLICT DO NOTHING.
-- ============================================================================

BEGIN;

-- ── 1. governance_actions (execution record) ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.governance_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Which action_key in governance_matrix this execution belongs to.
  action_key TEXT NOT NULL,
  -- Versioned policy that authorised this execution (FK to
  -- governance_matrix.id so the matrix row + rollback_pointer are joined).
  policy_version_id UUID NOT NULL
    REFERENCES public.governance_matrix(id) ON DELETE RESTRICT,
  -- Steward who drafted the mutation (the "Steward" tier).
  steward_id UUID NOT NULL REFERENCES public.users(id),
  -- Owner tier: the accountable approver the matrix's eligible_roles points
  -- to. For the meta-rule this is always a principal+sysadmin pair; for
  -- other actions the matrix row's eligible_roles decides.
  owner_role TEXT NOT NULL,
  -- Required quorum (from governance_matrix.required_approvers_count).
  required_approvers INTEGER NOT NULL CHECK (required_approvers >= 1),
  -- How many approvers have signed so far (0..required_approvers).
  signed_approvers INTEGER NOT NULL DEFAULT 0 CHECK (signed_approvers >= 0),
  -- The first signer's id (the "maker" of the two-person rule).
  maker_id UUID REFERENCES public.users(id),
  -- The second signer's id (the "checker"); NULL until the second sign.
  checker_id UUID REFERENCES public.users(id),
  -- Status: PENDING -> APPROVED -> EXECUTED / REJECTED / EXPIRED.
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','APPROVED','EXECUTED','REJECTED','EXPIRED')),
  -- Why the Steward is acting (free text, required for step_up_quorum).
  reason TEXT,
  -- The full context bundle the blueprint calls out: source excerpt,
  -- linter diff, dry-run diff, active policy_version, audit ref.
  context_bundle JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- FK to the outbox row that will fire when status flips to EXECUTED.
  outbox_ref UUID REFERENCES public.domain_outbox(id),
  -- FK to the audit_trail row written when EXECUTED.
  audit_ref UUID,
  -- When the action was opened / closed.
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Two-person invariant: APPROVED requires maker_id <> checker_id and
  -- both non-NULL. EXECUTED requires status was APPROVED at some point
  -- (enforced at the API layer via a state-machine check, not a trigger,
  -- because the trigger would need to look at the previous row).
  CONSTRAINT chk_two_person_when_approved CHECK (
    status <> 'APPROVED' OR (maker_id IS NOT NULL AND checker_id IS NOT NULL
                             AND maker_id <> checker_id)
  ),
  CONSTRAINT chk_signed_approvers_bounded CHECK (
    signed_approvers <= required_approvers
  ),
  CONSTRAINT chk_executed_requires_outbox CHECK (
    status <> 'EXECUTED' OR outbox_ref IS NOT NULL
  )
);
CREATE INDEX IF NOT EXISTS idx_governance_actions_pending
  ON public.governance_actions (status, opened_at DESC) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_governance_actions_policy
  ON public.governance_actions (policy_version_id, status);
CREATE INDEX IF NOT EXISTS idx_governance_actions_steward
  ON public.governance_actions (steward_id, status);
CREATE INDEX IF NOT EXISTS idx_governance_actions_action_key
  ON public.governance_actions (action_key, status, opened_at DESC);

-- ── 2. governance_action_history (append-only) ─────────────────────────────
-- One row per state transition. Never updated, never deleted; the 1-yr
-- hot / 8-yr R2 retention rule archives these whole.
CREATE TABLE IF NOT EXISTS public.governance_action_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  governance_action_id UUID NOT NULL
    REFERENCES public.governance_actions(id) ON DELETE CASCADE,
  from_status TEXT,               -- NULL on the first INSERT (PENDING).
  to_status TEXT NOT NULL,
  actor_id UUID NOT NULL REFERENCES public.users(id),
  actor_role TEXT NOT NULL,
  reason TEXT,
  context_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_governance_history_action
  ON public.governance_action_history (governance_action_id, created_at);
CREATE INDEX IF NOT EXISTS idx_governance_history_actor
  ON public.governance_action_history (actor_id, created_at DESC);

-- ── 3. RLS: governance_actions is readable by every authenticated role,
--      writable only by the two approver tiers (principal, sysadmin, admin,
--      oie — the Steward tier that drafts). ─────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.governance_actions'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.governance_actions ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS governance_actions_read_all ON public.governance_actions;
CREATE POLICY governance_actions_read_all
  ON public.governance_actions FOR SELECT
  USING (true);

DROP POLICY IF EXISTS governance_actions_write_steward ON public.governance_actions;
CREATE POLICY governance_actions_write_steward
  ON public.governance_actions FOR ALL
  USING (current_setting('app.role', true) IN ('admin','sysadmin','principal','oie'))
  WITH CHECK (current_setting('app.role', true) IN ('admin','sysadmin','principal','oie'));

GRANT SELECT ON public.governance_actions TO gate_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.governance_actions TO postgres;

DROP POLICY IF EXISTS governance_action_history_read_all ON public.governance_action_history;
CREATE POLICY governance_action_history_read_all
  ON public.governance_action_history FOR SELECT
  USING (true);

GRANT SELECT ON public.governance_action_history TO gate_app;
GRANT SELECT, INSERT ON public.governance_action_history TO postgres;

COMMIT;

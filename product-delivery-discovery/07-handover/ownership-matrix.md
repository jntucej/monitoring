# Ownership Matrix

**Status:** PARTIAL — operational ownership is encoded in the escalation ladder; a formal RACI-style ownership-matrix artifact was NOT found.

## What exists
- Escalation ladder (`escalation_contacts`, editable at `/sysadmin/actions`):
  | Level | Role | Wait | Channels |
  |---|---|---|---|
  | 1 | sysadmin | 0 min | telegram, email |
  | 2 | sysadmin | 15 min | telegram, sms |
  | 3 | principal | 60 min | telegram, sms, email |
  | 4 | admin | 240 min | sms, email |
  - source: `HANDOVER.md` §4; confidence HIGH, VERIFIED.
- After level 4: Tier-1 auto-actions continue, Tier-2 approval-required actions auto-reject after 24h, Tier-3 alerts write to `alerts` + `status_updates`.
  - source: `HANDOVER.md` §4; confidence HIGH.
- Two-person (maker-checker) ownership for DEBARRED/SUSPENDED + high-risk grants (`pending_approvals`).
  - source: `docs/SECURITY.md` §5; confidence HIGH.
- Deploy ownership: GitHub `production` environment reviewer rules (in GitHub, not repo).
  - source: `docs/PRODUCTION-STACK.md` §6; confidence HIGH.

## Not found (searched)
- No RACI matrix, no named support-contacts register, no ownership-matrix document.
  - searched: `docs/*` for "ownership matrix"/"RACI"/"support contacts" → none; `database/migrations/*` for a contacts/support table beyond `escalation_contacts` + `complaint_escalation_chains` → only those.
  - confidence HIGH that a formal ownership-matrix artifact is absent.

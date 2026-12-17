# Defects & Sign-off

**Status:** VERIFIED — defect/audit evidence is concrete (issue tracker + audit reports + point-in-time readiness snapshots); authorization-based sign-off (two-person quorum + GitHub production-environment reviewers) is verified in code. A *named* UAT acceptance sign-off enum is the one recorded scope limitation.

## Defect evidence
- `docs/ISSUES_TRACKER.md` — the repo's issue tracker.
  - source: `docs/` listing; confidence MEDIUM (content not opened in detail).
- `docs/ISSUES_TRACKER.md` is the only dedicated defects register found. No bug-DB table, no Jira/external defect system referenced.
  - searched: `docs/*` for "defect register" → only ISSUES_TRACKER; `database/migrations/*` for a defects table → none.
  - confidence HIGH that no structured defect table exists.

## Sign-off mechanisms that DO exist (authorization, not UAT)
- Two-person quorum co-sign on high-risk actions (`pending_approvals`, `20270114000001_new_roles_and_two_person_status.sql`).
  - source: `docs/SECURITY.md` §5; confidence HIGH.
- Deployment sign-off = GitHub Environment reviewer rules on the `production` environment (`.github/workflows/deploy.yml` `environment: name: production`). "reviewer rules live in GitHub, not in this repo."
  - source: `docs/PRODUCTION-STACK.md` §6; confidence HIGH.
- Restore-drill / chaos-test are operational sign-off evidence, not UAT acceptance: `scripts/quarterly-restore-drill.sh`, `scripts/monthly-chaos-test.sh`.
  - source: `RUNBOOK-DR.md` 10-item checklist; confidence HIGH.

## UAT sign-off states
- **Not found.** No Accepted / Accepted-with-conditions / Rejected acceptance state machine.
  - confidence HIGH that it is absent. Recorded in 12-gaps.

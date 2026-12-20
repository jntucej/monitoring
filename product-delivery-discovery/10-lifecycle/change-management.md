# Change Management

**Status:** PARTIAL — the repo has strong change *control* (branching, PR merge rules, CI gates, signed releases, audit chain) but no named "change management" process document (e.g., a change board / change record model).

## Change control mechanisms (VERIFIED)
- Branching / merge rules: `docs/BRANCHING.md`, `docs/BRANCH_RULES.md`, `docs/PULL_MERGE_RULE.md`.
  - source: `docs/` listing; confidence HIGH.
- CI merge gates: `ci.yml` (blocking typecheck/build/Jest/Playwright @smoke; advisory lint) + `database.yml` (migration replay, RLS, audit, role-scoping) + `security.yml` (blocking gitleaks + trivy).
  - source: `.github/workflows/*`, `docs/WORKFLOW-ARCHITECTURE.md`; confidence HIGH.
- Immutable audit trail: hash-chained `audit_events` + `audit-chain` cron; "if broken → freeze rows, open security incident, do NOT re-run."
  - source: `docs/PRODUCTION-STACK.md` §10/§14; confidence HIGH.
- Signed release artifacts: cosign keyless + SBOM attestation on `ghcr.io/<repo>/web:<sha>`.
  - source: `docs/PRODUCTION-STACK.md` §5; confidence HIGH.
- Deployment gated by `production` GitHub Environment (required reviewers in GitHub, not repo).
  - source: `docs/PRODUCTION-STACK.md` §6; confidence HIGH.
- Policy versioning: `policy_versions`, `policy_rule_versions`, policy linter + dry-run + rollback pointer.
  - source: `20270131000055_versioned_policy_tables.sql` (docs/universityos-gap-report.md "already exists"); confidence HIGH.
- Two-person change approval for high-risk actions: `pending_approvals` quorum.
  - source: `docs/SECURITY.md` §5; confidence HIGH.

## Not found (searched)
- No formal change-record/change-board/CCB data model, no "change calendar" (maintenance windows are cron-based, not a change-management artifact).
  - searched: `database/migrations/*` for change-management tables → none; `docs/*` for "change board"/"CCB"/"change management" → none (only the mechanism docs above).
  - confidence HIGH that a discrete change-management process artifact is absent. Recorded in 12-gaps.

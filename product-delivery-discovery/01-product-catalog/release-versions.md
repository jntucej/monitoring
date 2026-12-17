# Release versions of Gate Monitor

## Finding: commit-based versioning, no formal release tags
- 0 git tags. 3,051 commits on main.
  - source: `git tag` (empty), `git rev-list --count HEAD` → 3051; confidence HIGH, VERIFIED.
- `package.json` version is `1.0.0` (not a release train).
  - source: `package.json`; confidence HIGH.
- No CHANGELOG.md with version numbers. `CHANGES.md` is a decisions log for a "P0–P2 + Phase 5.5 pass", not versioned releases.
  - source: `CHANGES.md` header; confidence HIGH.
- The deploy pipeline signs release artifacts per commit SHA, not per version:
  - `.github/workflows/release.yml` builds + SBOM + cosign sign + attests `ghcr.io/<repo>/web:<sha>` (target `runner` only, not worker).
  - Deploy (`deploy.yml`) does NOT use the signed image — it rebuilds locally on the production host.
  - source: `docs/PRODUCTION-STACK.md` §5-6; confidence HIGH, VERIFIED.

## Inferred version/release records (from git history markers, not tags)
| "Version" marker | Evidence | Notes |
|---|---|---|
| Initial Supabase/Next.js migration | REPO_SUMMARY.md (HISTORICAL 2026-10-07) | early fix log, pre-self-hosted |
| Self-hosted Postgres 17 cutover | REPO_SUMMARY.md note + docs/TECH_STACK.md | "system now runs on self-hosted Postgres 17" |
| U1–U10 + U8.1 security/observability hardening | docs/SEQ-IMPLEMENTATION-FRAMEWORK.md | "all deployed" |
| P0–P2 + Phase 5.5 pass | CHANGES.md | operator desk + role dashboards |
| 2026-11 warden-role removal | src/lib/roles.ts comment + docs/INDEX.md | consolidation into principal |
| 2026-12-14 skill-bundles history rewrite | docs/INDEX.md (repo-hygiene/skill-bundles.md) | 217 M → 57 M, force-push |
| 2026-12-14 metrics fix (node-exporter name) | docs/PRODUCTION-STACK.md §13 "Closed 2026-12-14" | |
| UniversityOS/Sentinel/CEJ OS in-repo foundation | commit 86ad6842 (HEAD) | Stage 2 of integration |

## Compatibility / release-date evidence
- "Last Verified: 2026-11-26" — source: README.md, PRODUCT.md; confidence MEDIUM (self-reported, not a release date).
- `docs/pre-deployment-readiness-audit.md` records the last production deploy: `:pre-u7-u10-deploy` image tag + `pre-u7-u10-deploy.dump` backup.
  - source: `docs/INDEX.md` A-table; confidence MEDIUM.
- Migrations are timestamp-prefixed (e.g. `20271231000003`), so "dates" in filenames are forward-dated, not real calendar release dates. The repo uses a 2027/2028 scheme.
  - source: `database/migrations/` filename inspection; confidence HIGH.

## Open question
- No `release/` tag convention, no semantic versioning, no published release notes. Treat `1.0.0` as nominal only. UNKNOWN — searched: git tags (0), `release-evidence/` dir (contains point-in-time audit JSON, not releases), `docs/release-readiness-985c30db.md` (commit-scoped readiness, not a version).

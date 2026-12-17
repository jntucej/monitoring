# Deployment Runbook

**Status:** VERIFIED for the as-built pipeline; 10 documented production-grade gaps apply.

## As-built deploy (`.github/workflows/deploy.yml`)
- Trigger: push to `main` + manual dispatch; `production` GitHub Environment (reviewer rules in GitHub); `production` concurrency group (no parallel deploys).
- Steps: checkout → SSH connectivity pre-check → SSH into `SERVER_HOST` (`/opt/monitoring/compose`) → `git fetch && git reset --hard origin/main` → rsync `src/` + `database/migrations/` → `docker compose build web --no-cache` → `up -d --remove-orphans` → poll `gate_web` health 20×5s (does NOT fail the job) → `docker logs gate_web --tail 10` → Telegram notify.
  - source: `docs/PRODUCTION-STACK.md` §6; confidence HIGH, VERIFIED.

## Migration on deploy
- `migrate` service runs before `web` (web waits for `service_completed_successfully`); 409 SQL files applied in filename order by `scripts/migrate.ts`, deduplicated + checksum-drift guarded (`schema_migrations`).
  - source: `docs/PRODUCTION-STACK.md` §4; confidence HIGH.
- 6 UniversityOS migrations committed but not yet applied to the live DB; next deploy applies them — "take a verified dump first (§12)."
  - source: `docs/PRODUCTION-STACK.md` §4 Migrations + §13 item 9; confidence HIGH.

## Supporting workflows
| Workflow | Trigger | Purpose |
|---|---|---|
| `ci.yml` | PR + push main | typecheck, Jest gate suite (Postgres service), Playwright @smoke; does NOT run `next build` |
| `database.yml` | PR + push main | migration replay, RLS, audit constraint, role scoping on ephemeral PG |
| `infrastructure.yml` | compose/Dockerfile/script changes | `docker compose config`, boot test, perf budget |
| `security.yml` | PR + push + schedule | blocking gitleaks + trivy npm; advisory image/compose/falco scans |
| `release.yml` | push main / release | SBOM, GHCR image, cosign sign + attest (runner target only) |
| `maintenance.yml` | schedule + manual | weekly schema drift, schema.sql regen, artifact cleanup |
  - source: `docs/PRODUCTION-STACK.md` §6; confidence HIGH.

## Gaps (must-know for the handover engine)
- Worker image never rebuilt; deploy cannot fail; no automated rollback; first `next build` in prod; no staging; signed GHCR image unused.
  - source: `docs/PRODUCTION-STACK.md` §13; confidence HIGH.
- Rollback today = manual: `docker tag` previous images → `docker compose up -d --force-recreate web worker` (+ restore dump if schema changed).
  - source: `docs/PRODUCTION-STACK.md` §11 + `docs/runbooks/deploy-rollback.md`; confidence HIGH.

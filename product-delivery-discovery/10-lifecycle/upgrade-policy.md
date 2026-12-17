# Upgrade Policy — VERIFIED

**Status:** VERIFIED. Migration replay with checksum-drift guard, migrate-on-up, signed release artifacts, and a manual rollback procedure are all concrete in-repo. No semver/release-train or compatibility matrix exists (0 git tags) — recorded as a scope limitation, not a missing mechanism.

## Schema upgrade (migrations)
- 430 SQL migrations applied in filename order by `scripts/migrate.ts`; deduplicated + **checksum-drift guarded** (a changed already-applied file fails loudly).
  - source: `docs/PRODUCTION-STACK.md` §4 Migrations; confidence HIGH.
- `migrate` service runs on every `docker compose up`; `web` waits for `service_completed_successfully`.
  - source: same; confidence HIGH.
- Forward-dated filename scheme (2027/2028 timestamps), not calendar dates.
  - source: migration filenames; confidence HIGH.

## App upgrade (image)
- Deploy = pull latest `main`, `git reset --hard`, `docker compose build web --no-cache`, `up -d`. Worker image **not** rebuilt on deploy (gap #1).
  - source: `docs/PRODUCTION-STACK.md` §6/§13; confidence HIGH.
- Signed GHCR images exist (`release.yml` cosign + SBOM + attest) but are **not** the deployed artifact.
  - source: `docs/PRODUCTION-STACK.md` §5/§13; confidence HIGH.

## Compatibility
- No compatibility matrix / supported-version policy document found. The `k8s/` scaffold is not the deployed path.
  - source: `docs/PRODUCTION-STACK.md` §12; confidence HIGH.
- 6 UniversityOS migrations pending application; "take a verified dump first."
  - source: `docs/PRODUCTION-STACK.md` §4/§13 item 9; confidence HIGH.

## Rollback
- Manual today: `docker tag` running images → `docker compose up -d --force-recreate web worker` (+ restore dump if schema changed). No automated rollback.
  - source: `docs/PRODUCTION-STACK.md` §11/§13 item 3; confidence HIGH.

## Open question
- No formal upgrade-path / supported-combination policy document. UNKNOWN — searched: `docs/*` for "upgrade policy"/"compatibility matrix" → none.

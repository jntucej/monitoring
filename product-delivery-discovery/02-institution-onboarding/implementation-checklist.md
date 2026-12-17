# Implementation Manager — install/config steps, topology, environments

**Status:** VERIFIED. This is the most documented module in the repo.

## Deployment topology (as-built)
- 13 docker-compose services: postgres, redis, migrate, web, worker, caddy, cloudflared, prometheus, alertmanager, cadvisor, node-exporter, falco, llm-proxy.
  - source: `docs/PRODUCTION-STACK.md` §3 service inventory; `docker-compose.yml`; confidence HIGH.
- Trust boundaries: Cloudflare edge → cloudflared (outbound-only) → gate_caddy (loopback only) → gate_web → {postgres, redis}; Caddy strips X-Forwarded-*/x-middleware-subrequest.
  - source: `docs/PRODUCTION-STACK.md` §2; confidence HIGH.
- Host: Debian 13, 20 threads, 15 GiB RAM, 724 GB NVMe + 1.9 T external backup mount; Docker Compose under `gate-stack.service` systemd.
  - source: `docs/PRODUCTION-STACK.md` §1; confidence HIGH.

## Install/config steps
- First-time server setup: `docs/BASE-SETUP.md`.
- Operator runbook (restart/backup/restore/env/systemd/cutover): `docs/RUNBOOK.md` + top-level `RUNBOOK.md`.
- Keycloak/Google identity server setup: `docs/identity/server-setup/` — 14 numbered docs:
  1-google-cloud-project-setup, 2-google-oauth-client-setup, 3-keycloak-deployment, 4-keycloak-realm-configuration, 5-google-identity-provider-configuration, 6-oidc-client-configuration, 7-first-login-flow, 8-institutional-user-provisioning, 9-production-environment-variables, 10-reverse-proxy-and-https, 11-security-hardening, 12-production-verification, 13-troubleshooting, 14-rollback-and-recovery, + FINAL-MANUAL-CONFIG.md.
  - confidence HIGH, VERIFIED.
- Deploy pipeline: `.github/workflows/deploy.yml` (SSH → git reset --hard origin/main → rsync → docker compose build web → up -d → poll health → Telegram notify).
  - source: `docs/PRODUCTION-STACK.md` §6; confidence HIGH.
- Base setup script chain: `scripts/01-discover.sh`, `02-prepare.sh`, `03-deploy.sh`, `03b-harden.sh` (repo root listing).
  - confidence HIGH.

## Environments
- Environments that exist: **production only** (+ dev/local docker + CI ephemeral Postgres).
  - No staging target — explicit gap #5 in `docs/PRODUCTION-STACK.md` §13.
  - source: same; confidence HIGH, VERIFIED.
- k8s/ manifests are a scaffold, not the deployed path (single-host compose is live).
  - source: `docs/PRODUCTION-STACK.md` §12 "k8s/ manifests are a scaffold … not the deployed path"; `k8s/` dir; confidence HIGH.

## Config boot contract
- 3 layers: compose `${VAR:?}` interpolation; `scripts/validate-env.js` prebuild; runtime guards (`instrumentation.ts` exit on kiosk mode; `getEnv()` throws for AUTH_JWT_SECRET/QR_TOKEN_SECRET/MOBILE_TOKEN_SECRET <32 chars; `requireSecret("INTERNAL_MW_SECRET",32)`).
  - source: `docs/PRODUCTION-STACK.md` §7; confidence HIGH.

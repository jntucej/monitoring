# Gate Monitor — Production Stack (canonical reference)

**Scope:** the complete deployed stack — hardware, network path, every container,
data stores, build/release model, deploy pipeline, configuration contract,
observability, scheduled work, backups, and the known gaps to production-grade.

**Status:** single source of truth for "what runs in production and how it is
deployed." It describes the **as-built** system and separately labels the
**as-intended** hardening that is not yet implemented, so nothing here reads as
a claim about code that does not exist.

**Verified against:** `docker-compose.yml`, `Dockerfile`, `compose/Caddyfile`,
`.github/workflows/*.yml`, `scripts/validate-env.js`, `.env.example`,
`worker/index.mjs`, `k8s/` at commit `cce27534` (2026-12-14).

**Companion:** [`docs/env.production.example`](./env.production.example) — the
production environment template. Deeper references are linked at the end.

---

## 1. Hardware and OS baseline

| Item | Value | Source |
| :--- | :--- | :--- |
| OS | Debian 13 (Trixie) | `docs/SERVER_ARCHITECTURE.md` |
| CPU | 20 threads, no GPU | `docs/AI_MODEL_COMPATIBILITY.md` |
| RAM | 15 GiB total, ~8.9 GiB available with the stack up | `docs/AI_MODEL_COMPATIBILITY.md` |
| Disk | 724 GB NVMe (~198 GB free) + 1.9 T external log/backup mount (`/mnt/external-logs`) | `docs/AI_MODEL_COMPATIBILITY.md`, `docs/pre-deployment-readiness-audit.md` |
| Container runtime | Docker + Docker Compose v2 | `systemd/gate-stack.service` |
| Supervisors | `gate-stack.service`, `cloudflared-gate-monitor.service`, `gate-monitor-heal.service` | `systemd/` |
| Repo checkout | `/opt/monitoring/compose` | `.github/workflows/deploy.yml` |
| Environment files | `compose/.env` and `/opt/monitoring/env/production.env` (same secrets) | `docs/RUNBOOK.md` |
| Public hostname | `https://campus.ucej.in` | `deploy.yml` environment URL |

**Sizing note.** Declared container memory caps total ≈ 5.3 GB
(`postgres 2g + redis/web/worker/falco 512m each + prometheus 512m +
cadvisor/llm-proxy 256m + alertmanager 128m + node-exporter 64m`). `next build`
also needs ~4 GB of heap. The current box (≈16 GB / 20 threads) fits, but a
`--no-cache` rebuild during a deploy is the memory peak on the whole host.

---

## 2. Request path and trust boundaries

```
 Internet / campus clients
        │  HTTPS 443
        ▼
 Cloudflare edge  (TLS, WAF, DDoS)
        │  tunnel (outbound-only, no inbound port on the host)
        ▼
 cloudflared  ── host-mode systemd unit (recommended), or the
        │        compose `cloudflared` service under `--profile compose`
        ▼
 gate_caddy  127.0.0.1:80 / 127.0.0.1:443
        │   • security headers, HSTS, strips client-supplied
        │     X-Forwarded-* and x-middleware-subrequest
        │   • serves /status and /status-last.json from `status_data`
        │     (never depends on Next.js)
        ▼
 gate_web  Next.js 16 standalone `server.js` :3000   [gate-net]
        ├── gate_postgres 17.6 :5432                 [gate-net]
        ├── gate_redis 7 :6379                       [gate-net]
        ├── gate_prometheus :9090                    [monitoring-net]
        └── llm-proxy :8080 → host LLM gateway       [llm-net]
 gate_worker  Node cron/JOBS :3001 (falco webhook)   [gate-net]
```

**Trust boundaries**

1. **Edge → Caddy.** Only Cloudflare reaches Caddy; Caddy binds to loopback, so
   there is no direct inbound HTTP(S) path to the host.
2. **Caddy → web.** Caddy is the *only* component that adds/removes transport
   headers. It strips `x-middleware-subrequest` (CVE-2025-29927 defense),
   `X-Forwarded-Proto/Host`, and client-supplied auth headers before proxying.
3. **Middleware → handler.** `src/middleware/authorization.ts` verifies the
   session and SIGNS `x-mw-signature` / `x-mw-timestamp` with
   `INTERNAL_MW_SECRET`; handlers reject unsigned internal requests.
4. **App → database.** The app connects as `gate_app` (`NOBYPASSRLS`), never as
   the `postgres` superuser. RLS policies are the active defense layer; a
   boot-time posture assertion (`src/lib/rls-posture-guard.ts`) logs loudly on
   regression.
5. **Compose networks.** `gate-net` (app/data), `monitoring-net` (prometheus +
   cadvisor + node-exporter), `llm-net` (web + llm-proxy). Only `gate-net`
   carries application traffic.

---

## 3. Service inventory

`docker-compose.yml` defines 13 services. `mem` = declared `mem_limit`.

| Service | Image / build | Role | Ports | Mem | Healthcheck |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `postgres` | `supabase/postgres:17.6.1.136` | Primary DB (Supabase extension set, self-hosted — no Supabase cloud) | `5432:5432` | 2g | `pg_isready` |
| `redis` | `redis:7-alpine` | Cache, distributed rate limits, pub/sub, queues | `6379:6379` | 512m | `redis-cli ping` |
| `migrate` | `monitoring-web:latest` (runner target) | One-shot migration runner before web | — | — | — |
| `web` | `monitoring-web:latest` (Dockerfile `runner`) | Next.js 16 standalone BFF + SSR | internal 3000 | 512m | `wget /api/health` |
| `worker` | `monitoring-worker:latest` (Dockerfile `worker`) | 35 interval jobs + falco webhook | internal 3001 | 512m | present |
| `caddy` | `caddy:2-alpine` | Reverse proxy, headers, static status fallback | `127.0.0.1:80/443` | — | — |
| `cloudflared` | `cloudflare/cloudflared@sha256:4604b47…` | Container-mode tunnel (profile `compose` only) | outbound | — | — |
| `prometheus` | `prom/prometheus:v3.1.0` | Metrics TSDB + alert rules | `127.0.0.1:9090` | 512m | `/-/ready` |
| `alertmanager` | `prom/alertmanager:v0.28.1` | Alert routing → webhook → Telegram | `127.0.0.1:9093` | 128m | present |
| `cadvisor` | `gcr.io/cadvisor/cadvisor:v0.51.0` | Container-level metrics | — | 256m | `/healthz` |
| `node-exporter` | `prom/node-exporter:v1.8.2` | Host metrics | — | 64m | — |
| `falco` | `falcosecurity/falco-no-driver:aarch64-0.39.2` | Runtime threat detection → worker webhook | — | 512m | — |
| `llm-proxy` | `node:20-alpine` | Bridges `llm-net` → host Ollama (`:11434`, OpenAI-compatible `/v1`) | `127.0.0.1:8080` | 256m | — |

**Data volumes** (named): `pgdata`, `redisdata`, `caddy_data`, `caddy_config`,
`uploads_data`, `status_data`, `prometheus_data`, `alertmanager_data`.
**Bind mounts:** `compose/Caddyfile`, `prometheus/*.yml`,
`prometheus/alertmanager.yml`, `./.metrics.token`, `./.alertmanager-token`,
`/var/run/docker.sock:ro` (worker), `./compose/static-status/`,
`${DRILL_EVIDENCE_DIR}:/opt/monitoring/drills/evidence:ro`,
`/root/.hermes/skills/production-error-hunter/data:/opt/hermes-data:ro`.

> ⚠️ `docker-compose.yml` publishes Postgres `5432:5432` and Redis `6379:6379`
> on **all interfaces**. In practice only the host firewall (UFW) prevents
> campus-network exposure. Binding them to `127.0.0.1:` is a pending hardening
> item (§14).

---

## 4. Data layer

### Postgres
- Image: `supabase/postgres:17.6.1.136` (plain Postgres + Supabase extension
  stack, e.g. `pgcrypto`). No external database service.
- Roles: `postgres` is the bootstrap superuser used **only** by the `migrate`
  service; `gate_app` is the runtime role and is forced `NOBYPASSRLS`.
- `POSTGRES_USER` **must remain `postgres`.** Migrations create and constrain
  `gate_app`; making `gate_app` the boot user self-locks the stack
  (`.env.example` documents this failure mode).
- Pool budget: `PG_MAX_POOL_SIZE` 20 (web) / 10 (worker) = 30 < default
  `max_connections` 100. Raise only with an external pooler.

### Migrations
- 409 SQL files in `database/migrations/`, applied in filename order by
  `scripts/migrate.ts`.
- Deduplicated by filename, recorded in `schema_migrations`, **checksum-drift
  guarded** (a changed already-applied file fails loudly).
- The `migrate` service runs on every `docker compose up`; `web` waits for
  `service_completed_successfully`.
- 6 UniversityOS migrations are committed but **not yet applied** to the live
  database. The next deploy will apply them — take a verified dump first (§12).

### Redis
- Authenticated (`requirepass`), persistent (`redisdata`).
- Used for cache, Redis-backed rate limiting, and job coordination. Rate
  limiting is **fail-closed**: if the shared store is unreachable, credential
  endpoints deny rather than fall back to per-replica counters.

### Uploads
- `uploads_data:/app/data/uploads` locally. `k8s/README.md` documents S3/MinIO
  for multi-replica, but the compose deployment is single-replica and local.

---

## 5. Build and image model

`Dockerfile` is a multi-stage build:

| Stage | Purpose | Notes |
| :--- | :--- | :--- |
| `deps` | Full dependency tree | `npm ci` (falls back to `--legacy-peer-deps`) |
| `prod-deps` | Prod-only tree for the runner | excludes jest/playwright/eslint/typescript |
| `builder` | `npx tsx scripts/build-app-map.ts && npm run build` | `NODE_OPTIONS=--max-old-space-size=4096` (override `NODE_MAX_HEAP_MB`); `SKIP_ENV_VALIDATION=1` |
| `runner` | Next.js standalone output | non-root `nextjs` (uid 1001), writes to `/app/.cache`, copies `scripts/`, `database/`, `tsconfig.json` so the `migrate` service can run in the same image |
| `worker` | Node worker | Alpine + `bash jq postgresql-client docker-cli coreutils` (Tier-1 auto-actions shell out to these); slim `worker/package.json` dep set |
| `dev` | `next dev` with host-mounted source | local only |

Images are local tags (`monitoring-web:latest`, `monitoring-worker:latest`).
`.github/workflows/release.yml` separately builds, SBOMs, cosign-signs, and
attests `ghcr.io/<repo>/web:<sha>` (target `runner` only — **not** the worker).

---

## 6. Deploy pipeline (as built)

`.github/workflows/deploy.yml` — single entry point, triggered by push to
`main` or manual dispatch. It declares the `production` GitHub Environment
(reviewer rules live in GitHub, not in this repo) and a `production`
concurrency group.

```
push → main
  └─ job: Deploy to Production (ubuntu-latest, environment=production)
       1. checkout
       2. SSH connectivity pre-check  (failure ⇒ deploy step skipped,
                                       job still reports success)
       3. appleboy/ssh-action on SERVER_HOST:
            cd /opt/monitoring/compose
            git fetch origin && git reset --hard origin/main
            rsync src/ and database/migrations/
            docker compose build web --no-cache
            docker compose up -d --remove-orphans
            poll gate_web health 20×5s   (does not fail the job)
            docker logs gate_web --tail 10
       4. post-deploy: echo "Deployment complete"
       5. always: Telegram notification
```

**As-built limitations** (tracked in §14): the worker is never rebuilt; the job
cannot fail on an unhealthy container; there is no rollback; the build happens
on the production host; there is no staging target; and the signed GHCR image
from `release.yml` is not what gets deployed.

**As intended** (not implemented): pull the signed image by SHA, run a verified
backup, run `migrate` explicitly, recreate `web` + `worker`, assert health and
smoke, and roll back to the previous SHA on failure.

### Supporting workflows

| Workflow | Trigger | Purpose |
| :--- | :--- | :--- |
| `ci.yml` | PR + push `main` | typecheck, Jest gate suite (with Postgres service), Playwright `@smoke`, advisory lint. **Does not run `next build`.** |
| `database.yml` | PR + push `main` | migration replay, RLS enforcement, audit constraint, role scoping on ephemeral Postgres |
| `infrastructure.yml` | compose/Dockerfile/script changes | `docker compose config`, boot test, perf budget |
| `security.yml` | PR + push + schedule | blocking gitleaks + trivy npm; advisory image/compose/falco scans |
| `release.yml` | push `main` / release | SBOM, GHCR image, cosign sign + attest |
| `maintenance.yml` | schedule + manual | weekly schema drift, schema.sql regen, artifact cleanup |

---

## 7. Configuration and secrets

Configuration lives in two files with identical secret values:
`/opt/monitoring/compose/.env` (compose) and
`/opt/monitoring/env/production.env` (systemd). `.env*` is gitignored; only
`.env.example` is tracked.

The full production contract, grouped by *why* each variable exists and which
ones refuse to boot when missing, is in
[`docs/env.production.example`](./env.production.example).

Three different layers enforce configuration:

| Layer | When | Behaviour |
| :--- | :--- | :--- |
| Compose interpolation `${VAR:?}` | `docker compose up` | aborts the whole stack |
| `scripts/validate-env.js` | `prebuild` / `NODE_ENV=production` | fails the build with a list of errors |
| Runtime guards | container boot / first use | `instrumentation.ts` **exits** on open-kiosk mode; `getEnv()` throws if `AUTH_JWT_SECRET`, `QR_TOKEN_SECRET`, `MOBILE_TOKEN_SECRET` <32 chars; `requireSecret("INTERNAL_MW_SECRET", 32)` throws on first signed request |

> ⚠️ Only `NEXT_PUBLIC_WS_URL` and `NEXT_PUBLIC_APP_URL` are declared as build
> ARGs, so they are the only `NEXT_PUBLIC_*` values baked into the client
> bundle. Setting another `NEXT_PUBLIC_*` in the server `.env` does not change
> an already-built bundle.

> ⚠️ `.env.example` ships `WEBAUTHN_RP_ID=monitor.cej.in` while the deploy
> target is `campus.ucej.in`. Set the real hostname in production; a mismatched
> RP ID breaks WebAuthn/MFA enrollment.

---

## 8. Observability and alerting

| Layer | Component | Notes |
| :--- | :--- | :--- |
| Metrics | `prometheus` scrapes `gate_web:3000/api/metrics` (DB-backed) **and** `gate_web:3000/metrics` (in-process registry) every 30 s, `gate_worker:3001/metrics` (queue depths), plus `gate_cadvisor:8080`, `node-exporter:9100`, `alertmanager:9093`, itself | Both web routes require `Authorization: Bearer $METRICS_SCRAPE_TOKEN`, read by Prometheus from `/etc/prometheus/metrics.token` (bind-mounted `.metrics.token`), and **fail closed** if the token is unset. One scrape targets one path, so the two web endpoints are separate jobs (`gate_web`, `gate_web_registry`); `http_requests_total` → `web_5xx_rate` comes from the registry job, `refresh_reuse_detected_total` → `RefreshReuseDetected` from the DB-backed one. |
| Dashboards | Grafana (external/optional) embedded server-side via `MONITORING_GRAFANA_*`; the token never reaches the browser | |
| Alerting | `prometheus/rules.yml` → `alertmanager` → `/api/webhooks/alertmanager` (`x-alertmanager-token`) → Telegram (`TELEGRAM_*`) | `/.alertmanager-token` is bind-mounted |
| App health | `/api/health` returns `{status}` only (200 healthy/degraded, 503 unhealthy); full diagnostics at `/api/admin/health/full` (admin session) | used by the compose healthcheck and uptime monitors |
| Static status | Caddy serves `status_data/status.html` + `status-last.json` even when `web` is down | worker refreshes every 60 s |
| Runtime security | `falco` → `worker:3001/falco-webhook` | |
| Audit | Hash-chained `audit_events`; `audit-chain` cron reports `brokenLinks` | a broken chain is a security incident |

---

## 9. Scheduled work

### Worker intervals (`worker/index.mjs`, run once on start then on interval)

`rate-limit-cleanup` 5 m · `notification-dispatch` 30 s · `notification-retry`
5 m · `cleanup-ephemeral` 15 m · `audit-log-rotation` 1 h ·
`cleanup-movement-logs` 24 h · `hard-delete-expired` 1 h ·
`operator-action-maintenance` 5 m · `infra-snapshot` 1 m ·
`infra-forecaster` 5 m · `slo-snapshot` 5 m · `rearm-automation-controls` 1 m ·
`confirmation-sla` 5 m · `mess-poll-close` 1 m · `mess-anomaly-daily` 1 h ·
`attendance-sub-threshold` 24 h · `due-date-reminders` 1 h ·
`mess-secret-rotate` 6 h · `mess-conversion-track` 15 m · `sos-lease` 30 s ·
`sos-escalate` 30 s · `guard-ping-check` 2 m · `shift-auto-close` 5 m ·
`feed-expire` 15 m · `achievement-auto` 24 h · `leaderboard-refresh` 1 h ·
`presence-reconcile` 5 m · `backup-maintenance` 30 m ·
`campus-lifecycle` 5 m · `retention-cold-archive` 1 h · `outbox-relay` 30 s ·
`registration-provisioning` 1 m · `deadline-sweep` 1 m · `agent-loop` 5 m ·
`autopilot-outbox-bridge` 30 s

### Host cron (`/etc/cron.d/gate-jobs` → Caddy → `/api/cron/*`, `x-cron-secret`)

`gate-reconcile` */5 · `leave-chain` */30 · `complaint-triage` */30 ·
`mess-reconcile` 05:00 · `exam-eligibility-manifest` 22:00 ·
`birthday-check` 00:30 · `audit-chain` 02:00 · plus
`expire-passes` / `sla-breach` / `alerts-eval` / `retention` / `audit-rotate` /
`mess-finalize` / `mess-no-show-check`. Log: `/var/log/gate-cron.log`.

Backups: `/etc/cron.d/gate-backup` (see §12).

---

## 10. Security controls already in the stack

| Control | Where |
| :--- | :--- |
| Security headers + HSTS + `X-Frame-Options: DENY` | `compose/Caddyfile` |
| Per-request CSP with nonce + `strict-dynamic` | `src/middleware.ts` (Caddy deliberately does not set a second CSP) |
| `x-middleware-subrequest` stripping (CVE-2025-29927) | Caddy → 400 |
| Trusted-header signing (`x-mw-signature`, `x-mw-timestamp`) | `src/server/http/trusted-headers.ts` |
| Per-verb CSRF gate (Sec-Fetch-Site + Origin/Host) | `src/server/http/mutation-guard.ts`, `scripts/check-csrf-coverage.mjs` (651 routes / 717 verbs) |
| Redis-backed, fail-closed rate limiting | login and other expensive routes |
| Step-up auth on destructive routes | `requiresStepUp: true` (`muster/start`, `muster/[id]/close`, `admin/actions`, …) |
| RLS on all tables, `NOBYPASSRLS` app role, boot posture assertion | migrations + `src/lib/rls-posture-guard.ts` |
| Kiosk fail-closed boot guard | `src/instrumentation.ts` (exit 1) |
| Non-root containers (`nextjs` 1001, `cap_drop: ALL`, `no-new-privileges`) | `Dockerfile`, `docker-compose.yml` |
| Hash-chained audit trail + retention | `audit_events`, worker rotation |
| Secret scanning + dependency scanning | `.github/workflows/security.yml` |
| Signed release artifacts | `release.yml` (cosign keyless + SBOM attestation) |

---

## 11. Backup, restore, and DR

| Concern | Mechanism | Evidence |
| :--- | :--- | :--- |
| Daily logical backup | `pg_dump -Fc` via `/etc/cron.d/gate-backup` to `/mnt/external-logs` (1.9 T) | `scripts/backup-runner.mjs` |
| Verification | `scripts/verify-backup.sh` (`pg_restore --list`) | `docs/RUNBOOK.md` |
| Offsite | `worker/lib/s3-offsite.js`, `OFFSITE_S3_ENABLED` **disabled by default**, `AES256` + sha256 metadata | `docs/pre-deployment-readiness-audit.md` U10 |
| Restore drill | `scripts/quarterly-restore-drill.sh`, `scripts/monthly-readable-backup.sh` | |
| DB policy records | `backup_policies`, `recovery_points` (`is_latest_good`) | |
| Rollback (manual today) | `docker tag` the running images before deploy, then `docker compose up -d --force-recreate web worker` | `docs/pre-deployment-readiness-audit.md` |
| Static status during outage | Caddy serves last-known-good `/status` | `compose/static-status/` |

**DR posture:** single host, single Postgres. Recovery = restore the dump into
a fresh `pgdata` and recreate the stack. There is no hot standby. `RUNBOOK-DR.md`
and `docs/runbooks/` hold the procedures.

---

## 12. Capacity and scaling

| Dimension | Current | Headroom / next step |
| :--- | :--- | :--- |
| Concurrent operators | pool budget 30 connections | `PG_MAX_POOL_SIZE` 30 for ~50 operators; 50 + pgbouncer for 200+ |
| Web replicas | 1 | Compose can run N replicas only after shared uploads (S3) and sticky-free SSE are confirmed |
| Build memory | 4 GB heap | `--build-arg NODE_MAX_HEAP_MB=` |
| Disk | ~198 GB free + 1.9 T mount | Prometheus TSDB is the growth item |
| AI workers | ~8.9 GiB available, serialized M1/M2/M3 | no GPU; peak resident ≈3.5 GB |

**When Kubernetes becomes correct, not before:** more than one host, HA
requirement, or >1 campus. The `k8s/` manifests are a scaffold (namespace,
ExternalSecret, deployment, migrate job, network policy) and are not the
deployed path.

---

## 13. Known gaps to production-grade

| # | Gap | Evidence | Fix |
| :--- | :--- | :--- | :--- |
| 1 | Worker image never rebuilt on deploy | `deploy.yml:70` builds only `web` | build `web worker`, or pull both from GHCR |
| 2 | Deploy cannot fail | `deploy.yml:78-88` polls but never `exit 1`; SSH pre-check skip still succeeds | assert health, `exit 1`, fail the job |
| 3 | No automated rollback | no previous-image tag in the workflow | tag previous SHA, `rollback` step |
| 4 | `next build` first runs in production | `ci.yml` has no build job | add cached build to CI |
| 5 | No staging environment | only `main` + feature branches | second compose project + `staging` branch |
| 6 | DB/Redis published on `0.0.0.0` | `docker-compose.yml:32-33,58-59` | bind `127.0.0.1:` |
| 7 | Falco image is `aarch64`-only | `docker-compose.yml:480` | parameterise by `TARGETARCH` |
| 8 | Signed GHCR image is unused | `release.yml` builds `runner` only; deploy rebuilds locally | deploy by digest |
| 9 | 6 migrations pending, no backup gate in deploy | committed but unapplied | dump → migrate → verify in the pipeline |
| 10 | `test:ci` red | `check-role-scoping.sh`, `check-security.sh` | fix before making it a deploy gate |

**Closed 2026-12-14** (metrics were silently half-working):

- Host metrics were never collected — `prometheus.yml` targeted `node_exporter:9100` (underscore) while the compose service is `node-exporter`. Fixed, so `node_filesystem_*` / `volume_fill_ratio_high` work.
- `/api/metrics` was publicly readable (middleware bypass + Caddy proxies it). It is now bearer-guarded and **fails closed** when `METRICS_SCRAPE_TOKEN` is unset; the same token is sent by Prometheus via `credentials_file`.
- `worker_http_health_down` (`up{job="gate_worker"}`) could never fire because the worker was never scraped. A `gate_worker` job now scrapes `gate_worker:3001/metrics` (queue depths).

---

## 14. Incident quick reference

| Symptom | First check | Action |
| :--- | :--- | :--- |
| `gate_web` crash-loop | `docker logs gate_web`; `/tmp/gate-web-boot-failure.txt` | almost always a missing env contract value (§7) |
| 502/503 from Cloudflare | `docker inspect gate_web` → health; `docker logs gate_caddy` | if web is down, `/status` still serves via Caddy |
| DB connection refused | `docker compose ps postgres`; `pg_isready` | `docker compose restart postgres`; check pool budget |
| Redis down | `redis-cli -a "$REDIS_PASSWORD" ping` | rate limiting fails closed — login will 503 by design |
| Audit chain broken | `audit-chain` cron output | freeze affected rows, open security incident, do **not** re-run |
| Bad deploy | previous image tag / dump | re-tag previous images, `up -d --force-recreate`, restore dump only if schema changed |

---

## 15. Related documents

- `docs/env.production.example` — the production environment template (companion)
- `docs/SERVER_ARCHITECTURE.md` — container topology
- `docs/RUNBOOK.md` — operator procedures
- `RUNBOOK-DR.md`, `docs/runbooks/` — disaster recovery
- `docs/WORKFLOW-ARCHITECTURE.md` — CI/CD workflow ownership
- `docs/security/csrf-non-identity-gaps.md` — CSRF coverage audit
- `docs/pre-deployment-readiness-audit.md` — last production deploy record
- `docs/repo-hygiene/skill-bundles.md` — 2026-12-14 history rewrite record

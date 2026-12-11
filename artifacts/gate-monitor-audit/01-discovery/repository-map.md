# Gate Monitor — Repository Map
_Last scanned: 2026-12-11_

## Top-level directory inventory (file counts, node_modules excluded)

| Directory | Files | Description |
|-----------|-------|-------------|
| `src/` | 3557 | All application source: `src/app/` (2019), `src/components/` (1003), `src/lib/` (305), `src/server/` (86), `src/middleware/` (4), `src/stores/` (15), `src/hooks/` (74), `src/contracts/` (2), `src/workers/` (2), `src/instrumentation.ts`, `src/middleware.ts` |
| `scripts/` | 205 | DevOps CI/CD + QA tooling: shell scripts for checks (`check-*`), deploys (`01-discover.sh`–`03b-harden.sh`), smoke tests, backup runners, migration validators |
| `worker/` | 50 | Node.js background-job worker (`index.mjs`), 40+ ECA jobs under `worker/jobs/`, `worker/ops-agent.mjs` (AI ops agent), `worker/webhooks/falco_receiver.js` |
| `database/` | 409 | 349 SQL migrations under `database/migrations/` + `database/migrate` CLI tooling |
| `tests/` | 354 | Unit, integration, e2e (Playwright/Vitest), gate-policy, UI, AI, load, RAG tests |
| `docs/` | 283 | Design docs, runbooks, feature specs |
| `.github/` | 74 | CI/CD workflow YAML files + issue templates |
| `packages/` | 72 | Local workspace packages (shared utilities, contracts) |
| `k8s/` | 6 | Kubernetes Helm chart / manifests |
| `public/` | 39 | Static assets (images, favicon, etc.) |
| `prometheus/` | 3 | Alertmanager + Prometheus config YAML |
| `cloudflared/` | 1 | Cloudflare Tunnel token-managed ingress config |
| `compose/` | 16 | Docker Compose files: `docker-compose.yml`, Caddyfile, postgres config, `compose/security/*` (auditd, falco, pgaudit, sysctl hardening) |
| `services/` | 13 | Standalone service entrypoints (e.g. `bot_daemon.py` at root level) |
| `model-runtime/` | 13 | Local LLM model serving (MLX/ONNX) |
| `load/` | 2 | Load test scripts |
| `gis-data/` | 4 | GeoJSON / campus boundary data |
| `private/` | 1 | Private test fixtures (excluded from public) |
| `rust/` | 29756 | Rust WASM scanner module (`rust/` directory contains the scanner engine) |
| `security/` | 1 | Root-level security test config |
| `systemd/` | 3 | systemd unit files for production host |
| `team/` | 2 | Team role/credential reference files |
| `audit/` | 6 | Audit trail exports |
| `autopilot/` | 14 | Autonomous agent loop scaffolding |
| `UX_FORENSICS_V4_5_LC_PRO` | 9 | UX audit deliverables (historical) |
| `UX_FORENSICS_V5` | 14 | UX audit deliverables |
| `UX_FORENSICS_V6` | 8 | UX audit deliverables |
| `UX_FORENSICS_V7` | 12 | UX audit deliverables |
| `UX_FORENSICS_V8` | 17 | UX audit deliverables (latest) |
| `release-evidence/` | n/a | CI build evidence archive |
| `playwright-report/` | n/a | Playwright test report output (generated, not in git) |
| `test-results/` | n/a | Test output directory (generated) |
| `artifacts/` | 0 | Output directory for audit deliverables |
| `db/` | 1 | Legacy/alternate DB init |
| `monitoring/` | 0 | Legacy placeholder |
| `model_runtime/` | 2 | Python model runtime (legacy) |
| `root files` | ~40 | Markdown docs: `README.md`, `DESIGN.md`, `RBAC.md`, `AGENTS.md`, `CLAUDE.md`, `PRODUCT.md`, `RUNBOOK.md`, `TUNNEL.md`, etc. + `package.json`, `Dockerfile`, `gate.sh` |

## Key sub-tree structure

### `src/app/` — 2019 files, 65 top-level entries
- **Route groups (parenthesised):** `(admin)`, `(approver)`, `(family)`, `(home)`, `(mess)`, `(operator)`, `(ops)`, `(person)`, `(student)`, `(supervisor)`, `(sysadmin)`
- **Named pages:** `about/`, `admin/`, `alerts/`, `autopilot/`, `bootstrap/`, `campus/`, `chat/`, `circulars/`, `class-advisor/`, `class-sessions/`, `dean/`, `directory/`, `exam/`, `exam-branch/`, `exam-superintendent/`, `faculty/`, `forbidden/`, `help/`, `hierarchy/`, `lock/`, `login/`, `mentor/`, `mess/`, `mess-incharge/`, `metrics/`, `movements/`, `org-map/`, `positions/`, `profile/`, `record/`, `reset-password/`, `security/`, `settings/`, `support/`, `visitor/`, `warden/`
- **API route tree:** `api/` with 402 `route.ts` files (1108 sub-paths under `src/app/api/`)

### `src/components/` — 1003 files, 50 sub-directories
`admin/`, `analytics/`, `app-shell/`, `approver/`, `autopilot/`, `bot/`, `chat/`, `cinematic/`, `circulars/`, `common/`, `complaints/`, `context/`, `dashboard/`, `data-display/`, `engagement/`, `faculty/`, `family/`, `forms/`, `gate/`, `governance/`, `hod/`, `hostel/`, `inspector/`, `landing/`, `mess/`, `monitoring/`, `nav/`, `oie/`, `operator/`, `ops/`, `parent/`, `person/`, `presence/`, `principal/`, `profile/`, `records/`, `remotion/`, `retention/`, `scanner/`, `security/`, `shared/`, `shell/`, `spatial-map/`, `staff/`, `student/`, `supervisor/`, `sysadmin/`, `ui/`, `vp/`, `worker/`

### `src/server/` — 86 files, 4-layer architecture
- `http/` — route handler wrappers: `response.ts`, `errors.ts`, `mutation-guard.ts`, `cron-auth.ts`, `trusted-headers.ts`
- `policy/` — domain rule engines: `routes.ts`, `roles.ts`, `gate-access.ts`, `lockdown.ts`, `lockout.ts`, `passwords.ts`, `attendance-verdict.ts`, `gate-schedule.ts`, `student-exit.ts`, `mess/`, `health/`
- `services/` — orchestration: `auth/`, `gates/`, `gates-schedules/`, `occupancy/`, `scan/`, `mess/`, `operator/`, `analytics/`, `alerts/`, `audit/`, `autonomous/`, `autopilot/`
- `repositories/` — data access: `gates/`, `gate-schedules/`, `occupancy/`, `scans/`, `login-attempts/`, `lockdown/`, `hostel/`, `departments/`, `alerts/`, `analytics/`, `audit/`, `health/`, `predictions/`, `daily-stats/`, `mess/`

### `src/lib/` — 305 files
Core primitives: `api-chain.ts`, `auth-token.ts`, `db.ts`, `postgres.ts`, `rate-limit.ts`, `csrf.ts`, `webauthn.ts`, `sse-ring-buffer.ts`, `sse-registry.ts`, `s3-storage.ts`, `kernel/outbox.ts`, `kernel/policy-linter.ts`, `kernel/llm-circuit-breaker.ts`, `kernel/catalog-cache.ts`

### `src/middleware/` — 4 files
`activeShift.ts`, `authorization.ts`, `entityAuthorization.ts`, `metrics.ts`

### `src/stores/` — 15 Zustand/Jotai stores
`adminStore.ts`, `authStore.ts`, `gateStore.ts`, `operatorStore.ts`, `scanStore.ts`, `supervisorRetentionStore.ts`, etc.

### `worker/` — 50 files
- `index.mjs` — worker entrypoint
- `jobs/` — 40+ scheduled jobs (outbox relay, shift close, mess rotation, retention archive, etc.)
- `lib/` — `sms-provider.js`, `s3-offsite.js`
- `ops-agent.mjs` — AI ops agent loop
- `webhooks/falco_receiver.js` — Falco webhook receiver


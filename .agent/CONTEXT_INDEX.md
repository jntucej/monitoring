# Gate Monitor — Context Index (compact repo map)

Updated from reconnaissance. Each subsystem: purpose / entrypoint / key files / deps /
migration status. Do not duplicate source code here.

## frontend
- purpose: presentation, interaction, viz, local UI state. Existing Next.js 16.
- entrypoint: `src/app/` (route groups: (admin) (sysadmin) (operator) (student) (approver) ...)
- key files:
  - `src/lib/api-chain.ts` — `withApiChain` security/request orchestrator (THE contract)
  - `src/middleware/authorization.ts` — `withAuthorization` RBAC engine
  - `src/lib/authContext.ts` — `requireAuthenticatedUser`, `requirePermission`, `validateResourceOperation`, `getGateStudentInfo`
  - `src/lib/auth-token.ts` — `verifyAccessToken` (JWT)
  - `src/lib/device-binding.ts` — `checkDeviceBinding` (dh claim)
  - `src/lib/rate-limit.ts` — `withRateLimit` (Redis Lua)
  - `src/lib/csrf.ts` — `assertCsrf`
  - `src/lib/validate-body.ts` — `validateBody` (single streamed read, Zod)
  - `src/server/http/trusted-headers.ts` — `signTrustedHeaders` (HMAC)
  - `src/middleware/entityAuthorization.ts` — `resolveEffectiveRole` (delegation)
  - `src/lib/postgres.ts` — `query` (pg pool)
- deps: Postgres (RLS), Redis, Caddy
- tests: `scripts/check-no-tabs.sh` + full `npm run test:ci` battery; `npx tsx scripts/verify-all-roles.ts`
- migration status: KEEP as-is (presentation layer). Point /api/* to Rust after per-route contract parity.

## backend (current, to be replaced by Rust core)
- purpose: auth, RBAC, domain, persistence, event processing, KPI, security, device ops
- entrypoint: `src/app/api/**/route.ts` (957 routes), `src/server/**`
- key files:
  - `src/server/services/auth/lockout.ts`
  - `src/server/services/gates/list.ts`
  - `src/server/services/scan/record.ts`, `scan/same-direction-guard.ts`
  - `src/server/services/autonomous/scanner/extractor.ts`, `autonomous/vision/visualGateway.ts`
  - `src/server/repositories/{gates,scans,occupancy,health,alerts,audit,lockdown,users,visitor-logs,door-schedules,...}`
- deps: Postgres, Redis
- migration status: SPLIT → Rust domain/application/infrastructure/interfaces/rbac

## rust (target — greenfield)
- purpose: authoritative control plane
- location: `rust/` (workspace, not yet created — this unit)
- crates: domain, application, infrastructure, interfaces, rbac
- deps: Axum, Tokio, Tower, Serde, SQLx (pg), tracing, structured errors
- migration status: NOT STARTED

## ai
- purpose: specialized LLM compute
- existing: `model-runtime/` (TS: manager, permission-engine, ocr, document-intelligence, conversation), `model_runtime/ocr.py`
- proxy: `gate_llm_proxy` (OmniRoute cloud AI)
- target: Rust AI gateway → Mojo/MAX where benchmark-justified; keep llama.cpp/MLX/OmniRoute fallback
- migration status: DEFERRED (benchmark first, rule 14/20)

## database
- migrations: `database/migrations/` (Postgres 17, RLS; gate_app role)
- schema: `database/schema.sql`, `database/bootstrap.sql`, `database/bootstrap-roles.sql`, `database/seeds/`
- key: role_registry, permission_state_machine, gate_passes, sessions, audit
- migration status: KEEP (Rust shares gate_monitor DB via SQLx; no destructive migration)

## devices
- device integration: scanner/vision extractors in `src/server/services/autonomous/{scanner,vision}`
- target: Rust `device_adapters` crate + SSE event bus
- migration status: NOT STARTED

## events / kpi / audit
- current: `src/server/services/analytics`, `repositories/daily-stats`, `repositories/predictions`
- target: Rust events crate + KPI service + audit
- migration status: NOT STARTED

## deployment
- `compose/` (Caddyfile, postgres, security, static-status) — the deployment root (NO `deployment/` dir)
- `docker-compose.yml` (gate_postgres/redis/web/worker/caddy/llm_proxy/prometheus/...)
- `compose/postgres/` — per-container memory caps
- migration status: ADD `rust` service + wire Caddy route; do NOT restart prod without approval

## observability
- Prometheus / Alertmanager / cAdvisor / node_exporter / falco / Grafana-Loki-Alloy (`/opt/server-monitoring`)
- Rust: `/metrics` + tracing + audit
- migration status: NOT STARTED

## worker
- `worker/index.mjs` — node job scheduler + autonomous SRE loop (`infra_sre_loop`)
- migration status: KEEP for now; SRE loop logic candidate for Rust later (do not rewrite blindly)

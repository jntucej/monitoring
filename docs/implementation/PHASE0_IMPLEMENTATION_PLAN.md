# Phase 0 → Consolidated Implementation Plan

**Source of truth:** Gate Monitor/UniversityOS monorepo at `/root/monitoring`
**Capacity lab:** `/opt/universityos-capacity-lab`
**Decision model:** All numbers MEASURED or UNKNOWN — no estimates. No production load tests, no DB migrations, no resource-limit changes, read-only workloads only.

---

## Phase 0 Discovery — Complete

### A. Observability & Telemetry Stack (existing infrastructure only)

| Layer | Technology | Location | Status |
|-------|-----------|----------|--------|
| Metrics collection | In-memory Prometheus collector (`src/lib/metrics/index.ts`) | In-process | EXISTING |
| Metrics exposition | `/api/metrics` (DB-backed from `api_metrics` table) | `src/app/api/metrics/route.ts` | EXISTING |
| Prometheus query proxy | `src/lib/monitoring.ts` (promQuery/promQueryRange/lokiQueryRange) | `src/lib/monitoring.ts` | EXISTING |
| Prometheus scrape target | `gate_prometheus:9090` + `mon_prometheus:9090` fallback | env vars | EXISTING |
| Log aggregation | Loki (`mon_loki:3100`) | env var | EXISTING |
| Visualization | Grafana (`100.122.7.62:3001`) | env var | EXISTING |
| OpenTelemetry / tracing | None found | — | **MISSING** (UNKNOWN) |
| Distributed tracing | `src/lib/agent/tracer.ts` (agent traces only, PG table `agent_traces`) | agent scope only | PARTIAL |

**Key gap:** No OpenTelemetry SDK, no W3C trace context propagation, no span instrumentation, no service-map dependency tracking beyond the `service-dependency` UI page.

### B. Metrics Pipeline (confirmed end-to-end)

1. **Middleware** `src/middleware/metrics.ts` wraps every route handler:
   - Measures `duration`, captures `status_code`, `method`, `path`, `route`, `user_id`, `role`, `csrf_result`, `rate_limit_hit`
   - Calls `logMetrics()` which INSERTs into `public.api_metrics` (async, non-blocking)
   - Skips health/metrics paths unless `LOG_HEALTH_CHECKS=1`

2. **Storage** `public.api_metrics` table (schema.sql line 480):
   - `id UUID PK`, `path VARCHAR(255)`, `method VARCHAR(10)`, `status_code INTEGER`, `response_time INTEGER`, `error TEXT`, `timestamp TIMESTAMPTZ`
   - RLS enabled (line 990)
   - Note: `route` and `user_id`/`role` columns are NOT in the CREATE TABLE — they're referenced in the INSERT but missing from schema. **INCONSISTENCY** (UNKNOWN impact)

3. **Exposition** `/api/metrics` → Prometheus text format (0.0.4), scrape-token authenticated, 60 req/min rate limit

4. **Consumption** Named queries in `src/lib/monitoring/registry.ts` (QUERY_REGISTRY):
   - `fleet.http_rate`, `fleet.http_errors`, `fleet.http_p95`, `fleet.http_total` — from `api_requests_total` Prometheus metrics (scraped from `/api/metrics`)
   - Fleet/host/PG metrics from node_exporter, pg_exporter, container metrics

5. **UI consumption:**
   - `/api/system-admin/api-observability` → per-endpoint RPS/error rate/p50 from Prometheus
   - `/api/system-admin/overview` → command center aggregate (containers, host, DB, alerts)
   - `/api/admin/monitoring/health/overview` → 24h per-hour error rate from `api_metrics`, PG connections, Prometheus containers, Redis health

### C. Alerting

| Component | Location | Channels | Status |
|-----------|----------|----------|--------|
| Alert rules (CRUD) | `src/lib/alerting.ts` | webhook, email (Brevo SMTP), opsgenie/pagerduty (documented no-op) | EXISTING |
| Alert history | `public.alerts` table | — | EXISTING |
| Dedup window | 15 min in-memory Map | — | EXISTING |
| Cron alert eval | `src/app/api/cron/alerts-eval/route.ts` | `api_metrics` 5xx count over 15 min | EXISTING |
| System alerts table | `public.system_alerts` | — | EXISTING |
| Grafana alerting | External Grafana at `100.122.7.62:3001` | — | EXISTING (external) |

### D. Rate-Limit Policies (U4 gap C — central policy map)

`src/lib/rate-limit-policies.ts`:

| Category | windowMs | maxRequests | failClosed | Routes |
|----------|----------|-------------|------------|--------|
| auth | 60s | 100 | false | `/api/auth/login` etc. |
| otp | 60s | 5 | true | `/api/auth/reset-password` etc. |
| default | 60s | 120 | false | unmatched |
| dashboard | 60s | 180 | false | `/api/dashboard/`, `/api/admin/` |
| admin-mutation | 60s | 20 | true | `/api/sysadmin/` |
| expensive | 60s | 5 | false | `/generate`, `/api/export/` |

Measured in Scenario D: dashboard policy (180 req/min/IP) is the ceiling at single source IP.

### E. Workers

| Worker | Schedule | Location | Function |
|--------|----------|----------|----------|
| deadline-ticker | 60s (if `DEADLINE_TICKER_ENABLED=true`) | `src/workers/deadline-ticker.ts` | Sweeps `deadline_watches` OPEN→BREACHED, emits to `domain_outbox` |
| outbox-relay | 30s (if `OUTBOX_RELAY_ENABLED=true`) | `src/workers/outbox-relay.ts` | Claims `domain_outbox` FOR UPDATE SKIP LOCKED, evaluates `automation_workflows`, dispatches |

### F. Security Infrastructure

| Component | Location | Purpose |
|-----------|----------|---------|
| Rate limiting | `src/lib/rate-limit.ts` | Per-IP + per-user (x-user-id from verified JWT), Redis primary + Postgres secondary + in-memory fallback |
| Identifier rate-limit | `src/lib/rate-limit-by-identifier.ts` | Additional per-identifier limit (login, email, code, roll) |
| CSRF | `src/lib/csrf.ts` | CSRF protection, `api_metrics.csrf_result` forensic column |
| DPoP | `src/lib/dpop.ts` | DPoP proof binding |
| Login lockout | `src/lib/login-lockout.ts` | Account lockout after failed attempts |
| Deception/honeytokens | `src/lib/deception.ts` | `admin-root-sys`, `sysadmin.canary`, `superadmin_backup` → critical alerts |
| Caddy L3 defenses | `compose/Caddyfile` | Strips x-middleware-subrequest, X-Forwarded-*, security headers |

### G. Sysadmin Command Center Routes

| Route | Page | API Backend | Purpose |
|-------|------|-------------|---------|
| `/system-admin` | Command Center | `/api/system-admin/overview` | Overall operational overview |
| `/system-admin/api-observability` | API Observability | `/api/system-admin/api-observability` | Per-endpoint RPS, error rate, p50 |
| `/system-admin/alerts` | Alerts | `/api/system-admin/alerts` | Alert management |
| `/system-admin/logs` | Logs | `/api/system-admin/logs` | Audit log viewer |
| `/system-admin/database` | Database | `/api/system-admin/database` | PG connections, long-running queries |
| `/system-admin/containers` | Containers | `/api/system-admin/containers` | Container state/CPU/memory |
| `/system-admin/redis` | Redis | `/api/system-admin/redis` | Redis health |
| `/system-admin/storage` | Storage | `/api/system-admin/storage` | Storage metrics |
| `/system-admin/service-dependency` | Service Dependency | — | Service map |
| `/system-admin/workers` | Workers | `/api/system-admin/workers` | Worker job monitoring |
| `/system-admin/security` | ServerGuard IDS | `/api/system-admin/serverguard` | IDS events |
| `/system-admin/runbooks` | Runbooks | — | Incident runbooks |

---

## Phase 0 Gap Analysis (UNKNOWN → needs confirmation)

| Gap | Detail | Severity | Resolution |
|-----|--------|----------|------------|
| No OpenTelemetry SDK | No `@opentelemetry` packages, no trace context propagation | HIGH | Phase 1.2 |
| No distributed tracing | Only agent-scoped traces in `agent_traces` table | HIGH | Phase 1.2-1.3 |
| `api_metrics` schema inconsistency | INSERT references `route`, `user_id`, `role`, `csrf_result`, `rate_limit_hit` | MEDIUM | **RESOLVED** — migrations `20261029000300_api_metrics_add_user` and `20270106000005_api_metrics_forensics` add all these columns. `schema.sql` base CREATE TABLE is supplemented by migrations. No action needed. |
| No service map | `service-dependency` UI page exists but no backend dependency discovery | MEDIUM | Phase 2 |
| No RUM (real-user monitoring) | No frontend telemetry beyond error boundary | MEDIUM | Phase 1.4 |
| Alert retention | `audit-rotate` cron not scheduled → `api_metrics` grew unboundedly | MEDIUM | Phase 1.5 |

---

## Consolidated Implementation Plan

### Principle: Telemetry storage = existing infrastructure only. No new platform by default.

### Phase 1: Observability Hardening (no protected infra changes)

| # | Task | Rationale | Effort |
|---|------|-----------|--------|
| 1.1 | Fix `api_metrics` schema: add missing columns (`route`, `user_id`, `role`, `csrf_result`, `rate_limit_hit`) OR update INSERT to match schema | Schema inconsistency risks silent metric loss | Small |
| 1.2 | Add OpenTelemetry SDK + auto-instrumentation for Next.js API routes (span per request, trace context propagation) | Distributed tracing gap | Medium |
| 1.3 | Add W3C traceparent/tracestate extraction & injection in middleware + Caddy headers | Cross-service trace continuity | Medium |
| 1.4 | Add RUM instrumentation (Web Vitals + client error capture → `/api/dev/contact` already exists) | Frontend blind spot | Small |
| 1.5 | Schedule `audit-rotate` cron for `api_metrics` retention | Unbounded growth risk | Small |
| 1.6 | Add Prometheus alert rules for: rate-limit saturation (429 rate), p95 > threshold, 5xx spike, DB connection pool >80% | Proactive alerting | Small |
| 1.7 | Verify Grafana datasource → Prometheus + Loki connectivity | Visualization backbone | Small |

### Phase 2: Observability Build-Out (role-wise analytics + security)

| # | Task | Rationale | Effort |
|---|------|-----------|--------|
| 2.1 | Role-wise analytics API (`/api/analytics/role-wise`) — aggregate metrics by role from `api_metrics` + `audit_logs` | Locked architecture decision | Medium |
| 2.2 | Restricted individual audit API (`/api/analytics/audit/:userId`) — role-gated, requires step-up auth | Locked architecture decision | Medium |
| 2.3 | Security incident response dashboard — integrates deception alerts, rate-limit hits, login lockouts | Incident response within safety boundaries | Medium |
| 2.4 | Automated alert escalation (webhook → email → page) with dedup | Alerting completeness | Small |

### Phase 3: Capacity & Exam Simulation (protected infra gate)

| # | Task | Rationale | Effort |
|---|------|-----------|--------|
| 3.1 | Exam-day simulation test harness (attendance/QR + results-release) | Locked architecture decision | Medium |
| 3.2 | Capacity re-test under exam-day load profile | Validates capacity model | Medium |
| 3.3 | Protected infrastructure changes ONLY after plan review gate | User preference | — |

---

## Review Gate (REQUIRED before Phase 3)

**No protected infrastructure changes** (DB migrations, resource-limit changes, production load tests, new telemetry platform) proceed without explicit user review of this plan.

### Artifacts already delivered (Scenario D / run 004)
- Catalog: `runs/catalog.sqlite3` — run `2026-12-25_004`, 6 stages, assessment (sustainable 25 VUs / 8.60 RPS / rate-limit ceiling)
- Raw: `runs/raw/auth_dashboard_20261225_004.json`
- Normalized: `runs/reports/auth_dashboard_20261225_004_summary.csv` + `.json`
- Export: `runs/exports/universityos_capacity_2026-12-25_004.zip` + `manifest_2026-12-25_004.json` (SHA-256)
- Report: `runs/reports/CAPACITY_REPORT.md` — Scenario D section added

### Measured capacity summary

| Scenario | Sustainable | Recommended | RPS | p95 | First Bottleneck |
|----------|------------|-------------|-----|-----|------------------|
| Mixed (unauthenticated) | 75 | 50 | ~31 | ~10 ms | App request concurrency |
| Scenario D (authenticated dashboard) | 25 | 25 | 8.60 | 23.41 ms | Rate-limit policy per IP (180 req/min) |

---

**Next step:** User review of this consolidated plan before any Phase 3 protected infrastructure changes.

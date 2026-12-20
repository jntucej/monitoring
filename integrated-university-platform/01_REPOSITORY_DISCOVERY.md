# 01 — Repository & Deployment Discovery

Read-only. No changes made.

## 1. Repositories found

### Gate Monitor (also the "Campus OS" domain) — VERIFIED IMPLEMENTATION
- **Path (workstation):** `/Users/akarsh/monitoring`
- **Remote:** `git@github.com:jntucej/monitoring.git`
- **Local HEAD:** `3a6be22a` (clean tree). **Gate-server HEAD:** `17d532cc2` (per ecosystem-baseline, 2026-12-15).
- **Stack:** Next.js 16.4.6 App Router (467 pages, 798 API route handlers), React 19.3.1, TS,
  Tailwind; PostgreSQL 17 (supabase/postgres:17, RLS, 321+ forward migrations); Redis 7
  (ioredis + Lua rate-limiting); Node worker (29 jobs + ops-agent); Caddy + Cloudflare Tunnel;
  LLM proxy + model-runtime (M1/M2/M3); Prometheus/Alertmanager/cAdvisor/node-exporter/Falco.
- **Domain:** campus gate, hostel, academic, mess, and institutional operations. This is the
  platform the user calls "Campus OS". Evidence:
  - `database/migrations/20270131000051_zero_hardcoding_campus_os.sql` — creates `org_units`,
    `facilities`, extends `academic_regulations`, HNSW/pgvector; bridges live `departments`,
    `gates`, hostel blocks.
  - `route-inventory.md`: `/student` "KPI strip + campus pulse", `/sysadmin` "Sentinel dashboard (mock data)".
- **Note:** local and server checkouts differ (`3a6be22a` vs `17d532cc2`). The deployed truth is
  the server; the workstation copy is ahead/behind on the org-map refactor. Do not treat the
  workstation tree as the production schema.

### UniversityOS (control plane) — PARTIAL IMPLEMENTATION (code, not deployed)
- **Path (workstation copy):** `/Users/akarsh/Desktop/universityos/universityos`
  (also `/Users/akarsh/Desktop/universityos.tar.gz`).
- **Gate-server path:** `/root/universityos` — **local, no git remote**, HEAD `82cd091`.
- **Structure:**
  - `services/` — Python: `autonomous_orchestrator.py`, `autopilot/`, `memory-engine/` (Rust),
    `memory_engine_bridge.py`, `model_gateway.py`, `policy_engine.py`, `event_bus.py`,
    `execution_engine.py`, `integration_hub.py`, `gate_monitor_connector.py` (READ-ONLY),
    `agent_sdk.py`, `web_app.py` (32KB FastAPI).
  - `apps/web/` — Next.js UI (`server.js` + `public/`).
  - `agents/` — 5: university-core, student-services, academic, infrastructure, administration.
  - `packages/contracts/` — 6 JSON Schemas.
  - `deployment/` — Docker Compose scaffolding + tenant-onboarding.
  - `tests/` + `quality/` — pytest suites + browser/chaos/scenario harnesses.
- **Status label:** code present with tests, but **not running as a service** (ecosystem-baseline:
  "not running as a service; code only"). Self-reported 130/130 Python + 10/10 Rust passing —
  not re-run in Stage 0.
- **Key architectural claims (from frozen docs):**
  - Rust memory engine (tenant/scope-aware retrieval, token budgeting, provenance).
  - Rust deny-by-default policy engine.
  - Model gateway → local Ollama `qwen2.5:3b` (concurrency 1).
  - `/api/v1`, event envelope v1.0, at-least-once + idempotent consumers.

### AUTOPILOT runtime — VERIFIED DEPLOYMENT
- **Server:** `/opt/autopilot`, `/usr/local/bin/autopilot`; running in `gate_autopilot` container
  (`debian:bookworm-slim`, `:8401`, Rust binary v0.1.0).
- **Storage:** `gate_postgres` → separate DB `autopilot_runtime` (missions, mission_status,
  mission_transitions, mission_events, event_outbox, schema_migrations), scoped role
  `autopilot_runtime_app`. Same Postgres instance, logically isolated.

### Sentinella (NOT Sentinel) — VERIFIED DEPLOYMENT (third-party)
- **Server:** `/root/sentinella`, remote `git@github.com:salvatorecorvaglia/sentinella.git`, HEAD `419b8d3`.
- General-purpose system monitor (CPU/mem/disk/net/containers). Explicitly **not** the
  security-intelligence "Sentinel" role. See `00` and `20`.

### Sentinel (security intelligence) — MISSING / PROPOSED
- No service, no repo, no container on the discovered host. Only `sentinel_*` Postgres
  migrations that harden gate audit RLS/canary tokens exist inside Gate Monitor. The
  security-incident producer for Flow 4 does not exist.

## 2. Deployment topology (from frozen ecosystem-baseline, 2026-12-15)

Gate-server container set:
- `gate_web` (`monitoring-web`, `:80` via Caddy, `:3000`), `gate_worker`, `gate_postgres`
  (`:5432`), `gate_redis` (`:6379`), `gate_caddy` (`:80,443`), `gate_keycloak` (`:8081`, SSO/OIDC,
  independent Postgres `:5433`), `gate_llm_proxy` (`:8080`, **broken target**), `gate_autopilot`
  (`:8401`), prom/alertmanager/node_exporter/cadvisor (`:9090/9093/9100/8080`), `mon_*`
  (Grafana/Prom/Alloy/Loki on tailnet `100.122.7.62:3001`), `cloudflare-ddns`.

- **Identity:** Keycloak is the SSO authority; only Gate Monitor is wired to it today.
- **Databases are independent by design:** Gate Monitor `gate_monitor`, AUTOPILOT `autopilot_runtime`,
  Keycloak `postgres:16` — no cross-DB writes; integration is API + events.

## 3. Access / reachability

- Gate server SSH: `Host 100.124.223.58 / User ucej` (in `~/.ssh/config`, known_hosts has the key).
- **Stage 0 attempt: connection timed out** (not on tailnet/LAN from this workstation, or server
  offline). Live re-measurement of running resources (§2 of the mission) is blocked until this is
  resolvable. No live CPU/RAM/disk numbers were captured in this run; the figures in `05`/`06`
  come from the frozen 2026-11-28 budget doc, not a fresh measurement.
- No secrets, credentials, or student records are reproduced in these docs.

## 4. Duplication / shared / isolated (first pass)

| Thing | Finding |
|---|---|
| Student / attendance / academic data | **Single source** = Gate Monitor Postgres. UniversityOS must NOT create a second authoritative copy (frozen data-ownership doc). |
| Postgres | Shared instance, **separate databases + scoped roles** (gate_monitor / autopilot_runtime). No shared DB across ownership. |
| Redis | One instance; namespaces to be separated by ACL for UniversityOS. |
| Ollama | **One runtime** intended (qwen2.5:3b, concurrency 1). Do not add a second model runtime. |
| Rust memory + policy engines | UniversityOS-embedded (compiled into its services), not shared with Gate. |
| AUTOPILOT | Separate container + separate DB; already isolated from Gate Monitor. |
| Identity | Keycloak central; Gate wired, others not. |
| Observability | Shared `mon_*` (Grafana/Prom/Loki) — reuse read-only, no new broker. |

Next: `02_CURRENT_ARCHITECTURE.md`.

# 02 — Current Architecture (as discovered)

All statements are read-only observations. Evidence labels follow the mission's taxonomy.

## Gate Monitor / Campus OS — VERIFIED IMPLEMENTATION + VERIFIED DEPLOYMENT
- One Next.js app serves UI + API + session auth + RBAC; Postgres (RLS, `gate_app` role) is the
  authoritative source for students, gates, movement, visitors, passes, occupancy, academic regs.
- Worker process runs 29 scheduled/background jobs + ops-agent (heartbeat, cleanup, rate-limit
  fallback). Caddy ingress; Cloudflare egress. Observability is per-project Prometheus/
  Alertmanager/cAdvisor/node-exporter/Falco plus shared `mon_*` (Grafana/Loki/Alloy/Prom) on tailnet.
- Identity: Keycloak (independent Postgres) provides SSO/OIDC; admin wall verified returning 401 to
  unauthenticated (correct). DPoP RFC 9449 sender-constrained tokens in login/refresh.
- AI: `llm-proxy` (Node) + `model-runtime/` M1/M2/M3. **Currently BROKEN** — proxy still points at a
  removed OmniRoute port; Ollama binds a stale LAN alias unreachable from the compose networks.
- "Campus OS" domain (org_units/facilities/academic_regulations/pgvector HNSW) is bridged from the
  live departments/gates/hostel tables — not a separate system.

## UniversityOS — PARTIAL IMPLEMENTATION (code present, NOT deployed as a service)
Control-plane stack:
- `web_app.py` (32KB FastAPI) at `/api/v1`.
- `autonomous_orchestrator` → AUTOPILOT planner/executor/recovery (bounded plan/delegate/retry/cancel, approval gating).
- Rust **memory engine** (tenant/scope retrieval, token budgeting, provenance, dedup, expiration).
- Rust **policy engine** (deny-by-default capability checks, tenant isolation, approval binding, audit).
- **model gateway** (runtime discovery, bounded inference, structured-output validation, graceful `MODEL_UNAVAILABLE`).
- **agent SDK** + 5 institutional agents (university-core, student-services, academic, infrastructure, administration).
- **integration hub** + **read-only Gate Monitor connector** (`gate_monitor_connector.py`).
- **event bus** with envelope v1.0 (at-least-once, idempotent consumers, correlation/causation IDs, idempotency_key).
- Postgres authoritative for its own domain (tasks, memory records, audit, agent registry, approvals); NOT for institutional records.

## AUTOPILOT — VERIFIED DEPLOYMENT
Rust runtime in `gate_autopilot` (`:8401`), its own `autopilot_runtime` DB on the shared Postgres,
scoped role. Health + mission store confirmed live. Concurrency=1, frozen budgets.

## Sentinel — MISSING / PROPOSED
No service. Sentinella (`/root/sentinella`) is an unrelated OSS system monitor. Security-intelligence
producer does not exist; `sentinel_*` migrations only harden gate audit/canary tokens.

## Cross-system integration today — mostly ABSENT
- Versioned event schema registry: PARTIAL (UniversityOS contract v1.0 exists; not consumed by Gate/Sentinel).
- Unified service registration/health registry: MISSING.
- Cross-service incident correlation: MISSING.
- Identity federation: PARTIAL (Keycloak present; only Gate Monitor wired).

Diagram (logical, current):

```
            +-------------------------- Gate server --------------------------+
  Internet --> Caddy(:80/443) --> gate_web(Next) --+--> gate_postgres(:5432)
  cloudflare tunnel              ^                 |        (gate_monitor; RLS; gate_app)
                                |                   +--> gate_redis(:6379)
                          gate_caddy               \-> gate_worker (29 jobs)
  Keycloak(:8081 + own PG :5433)  <-- SSO --> gate_web
  gate_llm_proxy(:8080) [BROKEN target] --> Ollama qwen2.5:3b (bind mismatch)
  gate_autopilot(:8401, Rust) --> gate_postgres.autopilot_runtime
  mon_* (Grafana :3001 tailnet / Prom / Loki / Alloy) <== scrape (read-only)

   UniversityOS code (/root/universityos) -- NOT running; would add:
   FastAPI + AUTOPILOT + Rust mem/policy + model-gateway + 5 agents + read-only connector
```

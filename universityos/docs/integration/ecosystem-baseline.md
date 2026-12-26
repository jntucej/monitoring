# Ecosystem Baseline — Inspection & Classification

Generated: 2026-12-15 (IST). Read-only inspection. No changes were made to produce this baseline.

## 1. Repositories & branches

| Repo | Path | Branch | Remote | Head |
|---|---|---|---|---|
| UniversityOS (control plane) | `/root/universityos` | `main` | **none** (local) | `82cd091` |
| Gate Monitor | `/root/monitoring` | `main` | `git@github.com:jntucej/monitoring.git` | `17d532cc2` |
| Sentinella (upstream OSS system monitor) | `/root/sentinella` | `main` | `git@github.com:salvatorecorvaglia/sentinella.git` | `419b8d3` |
| AUTOPILOT runtime (deployed binary + `/srv/ai-engine`) | `/opt/autopilot`, `/usr/local/bin/autopilot` | — | — | running in `gate_autopilot` container |

> **Sentinel vs Sentinella:** the ecosystem "Sentinel" (security intelligence / threat
> detection) is a *planned* responsibility. The only "Sentinel*" artifact on this host is
> **Sentinella**, a third-party general-purpose system monitor (CPU/mem/disk/network/containers).
> It is **NOT** the Sentinel security-intelligence service. Sentinel is currently **MISSING /
> PROPOSED**. Do not conflate the two.

## 2. Running services (Docker, host)

| Container | Image | Health | Port (host-pub) | Role |
|---|---|---|---|---|
| `gate_web` | `monitoring-web:latest` | healthy | `:80` (via Caddy), `:3000` | Gate Monitor web + API (Next.js) |
| `gate_worker` | `monitoring-worker:latest` | healthy | — | Gate Monitor background jobs |
| `gate_postgres` | `supabase/postgres:17` | healthy | `127.0.0.1:5432` | Gate Monitor authoritative DB |
| `gate_redis` | `redis:7` | healthy | `127.0.0.1:6379` | Cache / rate-limit |
| `gate_caddy` | `caddy:2-alpine` | healthy | `127.0.0.1:80,443` | Ingress + security headers |
| `gate_keycloak` | `keycloak:26.3` | up | `127.0.0.1:8081` | **Identity (SSO / OIDC)** |
| `gate_keycloak_postgres` | `postgres:16` | healthy | `127.0.0.1:5433` | Keycloak user store |
| `gate_llm_proxy` | `node:20-alpine` | healthy | `127.0.0.1:8080` | LLM bridge (see §5 — BROKEN target) |
| `gate_autopilot` | `debian:bookworm-slim` | up | `127.0.0.1:8401` | **AUTOPILOT** runtime (Rust) |
| `gate_alertmanager/prometheus/node_exporter/cadvisor` | prom/* | healthy | `127.0.0.1:9090/9093/9100/8080` | Observability (per-project) |
| `mon_*` (grafana/loki/alloy/prometheus/exporters) | grafana/prom | up | `100.122.7.62:3001` (grafana, tailnet) | **Shared observability** |
| `cloudflare-ddns` | `favonia/cloudflare-ddns` | up | — | DNS |

Keycloak realms: **IMPLEMENTED** (public OIDC config reachable, admin API present at `/admin/realms` returning 401 to unauth — correct).

## 3. API surfaces probed (live, 2026-12-15)

| Endpoint | Result | Classification |
|---|---|---|
| `http://127.0.0.1:80/api/health` (gate_web) | `{"status":"healthy"}` | IMPLEMENTED |
| `http://127.0.0.1:8401/health` (autopilot) | `{"service":"autopilot","status":"ok","version":"0.1.0"}` | IMPLEMENTED |
| `http://127.0.0.1:8081/realms` (keycloak admin) | `{"error":"Unable to find matching target resource method"}` | PARTIAL (admin API reachable; public realm list shape differs) |
| `http://127.0.0.1:8081/admin/realms` unauth | HTTP 401 | IMPLEMENTED (correct auth wall) |
| `http://127.0.0.1:8080/healthz` (llm-proxy) | `{"ok":true,"target":"host.docker.internal:20128"}` | **BROKEN** — target still the removed OmniRoute port (see §5) |
| `http://127.0.0.1:9090/-/healthy`, `:9093/-/healthy` | HTTP 200 | IMPLEMENTED |
| `http://100.122.7.62:3001/api/health` (grafana, tailnet) | HTTP 200 | IMPLEMENTED |
| Ollama `http://<host>:11434/api/version` | connection failure (see §5) | **BROKEN / REQUIRES INFRA DECISION** |

## 4. Databases (independent, as required)

- **Gate Monitor:** `gate_postgres` → `gate_monitor` (authoritative; 321 migrations; RLS). **Untouched by integration.**
- **AUTOPILOT:** `gate_postgres` → `autopilot_runtime` (`missions`, `mission_status`, `mission_transitions`, `mission_events`, `event_outbox`, `schema_migrations`). Same PG instance, logically separate database + scoped role `autopilot_runtime_app`.
- **Keycloak:** `gate_keycloak_postgres` → independent instance.
- No cross-database writes exist today. All integration is via **API + events**, per directive.

## 5. Critical defect discovered: LLM layer is dead

Root cause chain:
1. Ollama (`/usr/local/bin/ollama`, user `ollama`) binds `OLLAMA_HOST=192.168.1.146:11434` (systemd override).
2. That address is the host's *other* LAN alias; the live LAN iface is `192.168.1.36`, and the Tailscale iface is `100.122.7.62`.
3. From inside the compose networks (`172.21/172.22/172.23.0.0/16`, all inside `172.16.0.0/12`) both `192.168.1.146` and `100.122.7.62` are **UNREACHABLE** to Ollama; `127.0.0.1:11434` refuses (not bound there).
4. `gate_llm_proxy` still targets `host.docker.internal:20128` (the removed OmniRoute port) → RAG + M1/M3 inference **fail**.

UFW already permits `172.16.0.0/12 → 11434`, so the firewall is not the blocker; the **bind interface** is.

**Classification:** the whole AI/document-intelligence path (RAG bot, M1/M2/M3 model runtime,
circulars OCR pipeline) is currently **BROKEN**. Fixing it requires one of:
- (a) rebind Ollama to `0.0.0.0:11434` (UFW still restricts source to 172.16/12 + tailnet), **or**
- (b) rebind Ollama to the Tailscale IP `100.122.7.62:11434` and point proxies there.

Both are running-infrastructure changes → **REQUIRES AUTHORIZATION** (directive §5/§10).

## 6. Classification summary (findings)

| Capability | Status |
|---|---|
| Gate Monitor web+API | IMPLEMENTED |
| Gate Monitor worker | IMPLEMENTED |
| Keycloak SSO (realm + admin wall) | IMPLEMENTED |
| AUTOPILOT health + mission store | IMPLEMENTED |
| Shared observability (Grafana/Prom/Alloy/Loki on tailnet) | IMPLEMENTED |
| Service-to-service **unified** health registry | **MISSING** |
| Centralized **service registration** endpoint | **MISSING** |
| Versioned **event schema registry** shared across services | PARTIALLY IMPLEMENTED (UniversityOS `event-contract.md` v1.0 exists; not consumed by Gate/Sentinel) |
| Cross-service **incident correlation** | **MISSING** |
| **Sentinel** security-intelligence service | **MISSING / PROPOSED** (Sentinella ≠ Sentinel) |
| Unified **identity federation** (Gate+Sentinel+AUTOPILOT → Keycloak) | PARTIALLY IMPLEMENTED (Keycloak present; only Gate Monitor wired) |
| LLM/document intelligence (RAG, M1/M2/M3) | **BROKEN** (§5) |
| UniversityOS control plane (`/root/universityos`) | not running as a service; code only |

## 7. Recommended safe first increment

**Service Health Federation & Unified Registry** — no infra change, no restart, no Gate Monitor
DB write. A new UniversityOS endpoint that:
- polls each live service's health endpoint (gate_web `:80/api/health`, autopilot `:8401/health`,
  keycloak admin 401 probe, prometheus `:-/healthy`, grafana `:3001/api/health`),
- publishes a versioned `service.health` event to the UniversityOS event bus,
- returns a single unified health/registry view.

This satisfies acceptance criteria "central monitoring accurately reports service health" and
"each service can be independently restarted" without touching protected systems.

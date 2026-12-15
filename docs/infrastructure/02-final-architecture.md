# 02 — Final Server Architecture

Phase 2 deliverable. Derived from evidence in `01-server-inventory.md` and
the live environment (compose files, Docker networks, systemd units).
Target: single-host, single-tenant, campus-scale.

---

## 1. Application architecture (confirmed boundaries)

| Component | Technology | Location |
|---|---|---|
| Frontend + BFF | Next.js (Node 20) | `gate_web` (web container, Next standalone) |
| Workers/cron/webhooks | Node 20 | `gate_worker` (separate container, own PG pool) |
| Main backend (future) | Rust + Axum (AutoPilot) | `gate_autopilot` — **not in the main compose file**; uses `docker-compose.autopilot.yml` |
| Database | PostgreSQL 17 (supabase image) | `gate_postgres` |
| Cache/events | Redis 7 | `gate_redis` |
| Reverse proxy | Caddy 2 | `gate_caddy` (:80/:443, bound 127.0.0.1; public via Cloudflare tunnel) |
| Ingress | Cloudflare (TLS/WAF) → host-mode `cloudflared` (systemd) | `cloudflared.service` + `cloudflare-ddns` container |
| LLM proxy | Node 20 | `gate_llm_proxy` (isolated on `llm-net`) |
| Migrations | `gate_migrate` (one-shot, `restart: "no"`) | runs before web/worker start |
| Security | Falco eBPF | **blocked by host kernel** (see §5) |
| Observability | Prometheus + Alertmanager + cAdvisor + node-exporter + Loki + Grafana + Alloy | `gate_*` + `mon_*` stacks |

Mojo/MAX: not present on this host; no deployment required.

## 2. Service boundaries

Current state vs. target:

| Project | Compose file | Status |
|---|---|---|
| Gate Monitor | `/opt/monitoring/compose/docker-compose.yml` | Live, healthy |
| AutoPilot (Rust) | `/opt/monitoring/docker-compose.autopilot.yml` | Running as `gate_autopilot`; separate binary + own DB (`autopilot_runtime`) on shared `gate_postgres` |
| Monitoring | `/opt/server-monitoring/docker-compose.yml` | Live (`mon_*` containers) |
| Sentinel | `/root/sentinella/` | In development — **no compose file yet**; not deployed |

Boundary verdict:
- Gate Monitor and AutoPilot share one `gate_postgres` instance with **separate databases** (`gate_monitor` vs `autopilot_runtime`) and separate app roles — acceptable, documented in `docs/CONTRACT.md` coexistence rules.
- `gate_autopilot` is on the `gate-net` network; it should not be able to reach web/worker. **Finding F-2** below.
- Shared infrastructure (Postgres, Redis, Caddy, Prometheus) is reached by explicit service names on named networks — no wildcard access. Good.

## 3. Network architecture

### 3.1 Existing Docker networks (live)

| Network | Members | Purpose |
|---|---|---|
| `compose_gate-net` | gate_web, gate_worker, gate_postgres, gate_redis, gate_migrate, gate_caddy, gate_autopilot, gate_falco | App + data plane |
| `compose_monitoring-net` | gate_prometheus, gate_alertmanager, gate_cadvisor, mon_* | Metrics plane |
| `compose_llm-net` | gate_web, gate_llm_proxy | LLM isolation |
| `server-monitoring_mon-net` | mon_prometheus, mon_grafana, mon_loki, mon_alloy, exporters | Monitoring stack |
| `monitoring_gate-net`, `compose_llm-net` | legacy duplicates | **Finding F-1: duplicate/stale networks** |
| `cloudflare-ddns_default` | cloudflare-ddns | DDNS egress only |

### 3.2 Target network model

```
                    ┌─────────────────────────────────────────────┐
  Cloudflare (TLS)  │              Host (cejtest)                 │
        │           │  cloudflared (systemd) ──► 127.0.0.1:80/443 │
        ▼           │        │                                   │
   campus.ucej.in  │   ingress-net (host-only, no bridge)        │
                    │        │                                   │
                    │  ┌─────┴─────┐                              │
                    │  │  Caddy    │  (publishes 127.0.0.1 only)  │
                    │  └─────┬─────┘                              │
                    │        │                                     │
                    │  app-net (bridge, no internal)               │
                    │  ├─ gate_web ──► llm-net ──► gate_llm_proxy  │
                    │  ├─ gate_worker                                 │
                    │  ├─ gate_migrate (transient)                    │
                    │  └─ gate_autopilot (Rust, :8401 localhost)     │
                    │        │                                     │
                    │  data-net (bridge, isolated)                  │
                    │  ├─ gate_postgres :5432 (127.0.0.1 only)      │
                    │  └─ gate_redis    :6379 (127.0.0.1 only)      │
                    │                                              │
                    │  mon-net (bridge, no published ports)        │
                    │  ├─ prometheus / alertmanager / cadvisor     │
                    │  ├─ node-exporter, postgres-exporter          │
                    │  └─ mon_grafana :3000 (127.0.0.1 / tailscale)│
                    └──────────────────────────────────────────────┘
```

Rules (all enforced in compose today except where flagged):
1. Postgres/Redis never publish on all interfaces — **done** (`127.0.0.1` bind, commit `00745370`).
2. App containers reach data via `data-net`; monitoring reaches data via `mon-net` exporter sidecars only.
3. No host networking anywhere — **verified** (none in use).
4. LLM proxy isolated on `llm-net`; only web + worker attach.

### 3.2b Public endpoints (single source of truth)

The campus gate system is served on one public host. All public URLs, docs,
and the app's `NEXT_PUBLIC_APP_URL` / `ALLOWED_ORIGIN` / `PUBLIC_BASE_URL`
reference **`campus.ucej.in`**. The older `monitor.ucej.in` host is **retired**
(it has no Cloudflare DNS record and the active cloudflared ingress no longer
routes to it) and has been removed from all docs (commit: domain sweep).

| URL | Purpose | Notes |
|---|---|---|
| `https://campus.ucej.in/` | Home / public landing | Cloudflare → cloudflared → Caddy :80 → gate_web |
| `https://campus.ucej.in/terms` | Terms of Service | Legal page (commit `dcf04edcf`), linked from /about, /help |
| `https://campus.ucej.in/privacy` | Privacy Policy (DPDP) | Legal page (commit `dcf04edcf`) |
| `https://campus.ucej.in/about` | About (links ToS + Privacy) | |
| `https://campus.ucej.in/help` | Help / support | |

- **TLS**: terminated at Cloudflare (Always-Use-HTTPS → 301 for http). Origin
  cert is a valid Let's Encrypt `CN=ucej.in` wildcard (auto-renewing, current
  window Dec 2026 – Mar 2027). No local/ACME cert is needed for public TLS;
  the "unsecured" flag in browsers is the Cloudflare TLS settings, not our cert.
- **Routing**: host-mode `cloudflared` (systemd) with a **remote** tunnel
  registered for `campus.ucej.in`. DNS record `campus.ucej.in` points to the
  Cloudflare edge (`104.21.85.108` / `172.67.204.161`), not the host.
- **Separate subdomains (do not conflate):** `home.ucej.in` (DDNS → 117.240.234.38,
  residential), `hooks.ucej.in` (webhook target). The external `omniroute.ucej.in` LLM gateway was decommissioned (2026-12-15); RAG LLM/embeddings now route to the local Ollama daemon.


### 3.3 Port inventory (target)

| Port | Bind | Service | Exposure |
|---|---|---|---|
| 80/443 | 127.0.0.1 | Caddy | Cloudflare tunnel only |
| 3000 | container | gate_web | app-net only |
| 3001 | container | gate_worker (health/webhooks) | app-net only |
| 5432 | 127.0.0.1 | gate_postgres | host-local only |
| 6379 | 127.0.0.1 | gate_redis | host-local only |
| 9090 | 127.0.0.1 | prometheus | host-local only |
| 9093 | 127.0.0.1 | alertmanager | host-local only |
| 3000 (mon) | 127.0.0.1 | mon_grafana | host-local / tailscale |
| 8401 | 127.0.0.1 | gate_autopilot | host-local only |
| 11434 | 100.122.7.62 (Tailscale) | host Ollama (OpenAI-compatible `/v1` at 100.122.7.62:11434) | host-local only (Tailscale bind) |

## 4. Docker standards audit (Phase 3)

Compliance against the container standards list:

| Standard | Status | Evidence / finding |
|---|---|---|
| Pinned image version or digest | Mostly | All infra images pinned (supabase/postgres:17.6.1.136, prom/prometheus:v3.1.0, caddy:2-alpine, cloudflared@sha256:...). **Finding F-3:** `monitoring-web:latest` / `monitoring-worker:latest` / `falcosecurity/falco-no-driver:latest` unpinned. Local builds by design, but the falco one should be pinned to a digest. |
| Non-root execution | Partial | web/worker run as `nextjs` user; postgres runs as supabase (fine); falco is `privileged` (required for BPF). **Finding F-4:** `gate_autopilot` runs as root inside `debian:bookworm-slim` with only `cap_drop ALL` — add `user:` directive. |
| Health checks | Yes | 7 of 14 services have healthchecks (postgres, redis, prometheus, cadvisor, web, worker, alertmanager). Missing: caddy, llm-proxy, node-exporter, falco (blocked), cloudflared, mon_*. Exporters don't need them; caddy/llm-proxy do (finding F-5). |
| Restart policy | Yes | `always` for long-run; `"no"` for migrate + falco (intentional, documented). |
| Resource limits | Partial | web 1g, worker 512m, falco 512m, autopilot 256M/1cpu (deploy.resources). **Finding F-6:** no global `com.docker.memlimit` cap; caddy/prometheus/llm-proxy have no mem_limit. |
| Read-only rootfs | Partial | worker + autopilot: `read_only: true` + tmpfs. web: not read-only (needs .next writes? actually standalone runner can be RO — finding F-7). |
| Minimal capabilities | Partial | worker/autopilot: `cap_drop ALL`. caddy/web: default caps + `no-new-privileges`. falco: `privileged: true` (unavoidable for eBPF). |
| No `latest` in prod | **Fail** | F-3 above. |
| Secrets mechanism | `.env` on host | `.env` at 0600 under /opt/monitoring/compose; not committed. ESO manifests exist under `k8s/` but unused (documented). Acceptable for single-host. |
| Log rotation | Yes | `journald` driver with `tag={{.Name}}`; journald rotation handles it. |
| Image cleanup policy | Missing | **Finding F-8:** no automated `docker image prune` / build-cache prune. ~2.7 GB build cache + old tags accumulate (cleaned once manually 2026-12-14). |
| Docker socket access | One container | `gate_worker` mounts `/var/run/docker.sock` (read-only) for auto-heal jobs — documented as C1 in compose; acceptable, noted in risk register. |
| Storage driver | overlay2 | Verified; no change needed. |
| Cgroup driver | systemd, v2 | Verified; matches Docker best practice. |

## 5. Findings register

| ID | Severity | Finding | Fix |
|---|---|---|---|
| F-1 | Low | Duplicate Docker networks (`monitoring_gate-net`, `compose_llm-net` vs `server-monitoring_mon-net`); some containers multi-homed | `docker network prune` after verifying membership; re-home mon_* stack fully |
| F-2 | Medium | `gate_autopilot` on `gate-net` can reach web/worker | Move autopilot to `data-net` + `app-net` only, or a dedicated `autopilot-net`; it needs Postgres only |
| F-3 | Medium | `falcosecurity/falco-no-driver:latest` unpinned | Pin to `:0.39.2` digest once the BPF blocker is resolved; until then document |
| F-4 | Low | `gate_autopilot` runs as root | Add `user:` in `docker-compose.autopilot.yml` |
| F-5 | Low | caddy + llm-proxy lack healthchecks | Add `wget`-based healthchecks |
| F-6 | Low | caddy, prometheus, llm-proxy have no mem_limit | Add caps in compose |
| F-7 | Medium | web container rootfs writable | Set `read_only: true` + tmpfs for `.next/cache` if standalone runner allows |
| F-8 | Low | No automated image/build-cache cleanup | Add weekly cron: `docker image prune -f` + `docker builder prune -f` (retention: 30 days) |
| F-9 | High | Falco blocked by host kernel BPF ringbuf restriction | Options: (a) build Falco kernel module against 6.12.113+deb13 headers, (b) move to Falco 0.4x with kernel-module mode on a non-hardened kernel, (c) accept gap and compensate with worker auto-heal + audit alerts. **Decision needed.** |
| F-10 | Low | `cloudflared` token in `.env` is `dummy-...oken` (placeholder) — host-mode systemd uses `/etc/cloudflared/token` instead | Remove the dummy line or mark it deprecated to avoid confusion |

## 6. Rollout plan (this doc's own changes)

Ordering respects "preserve working containers" (Phase 0 rule 4):

1. **Now (safe, compose-only):** F-5, F-6 (add healthchecks + mem limits), F-4 (autopilot user), F-10 (env cleanup). All applied without stopping gate_web/gate_worker.
2. **After approval:** F-2 (autopilot network isolation), F-7 (web read-only), F-8 (cleanup cron).
3. **Decision-gated:** F-9 (Falco path), F-1/F-3 (network prune + digest pinning — needs a redeploy window).

## 7. Sizing confirmation

- Container caps sum: ~5.3 GB (matches inventory).
- Host: 15.6 GiB RAM, 20 threads, 724 GB NVMe (13% used). 8 vCPU/16 GB/200 GB target from the plan is within actual hardware. No right-sizing needed.
- SPOF note: single host. Mitigations in place: daily `pg_dump` + restic + quarterly restore drill; Cloudflare tunnel gives DNS failover. Host death = full outage; acceptable at this scale, documented in RUNBOOK-DR.md.

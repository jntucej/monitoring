# 04 — Service Inventory

| Service | Language | Location | Running? | Data store | Isolation | Evidence |
|---|---|---|---|---|---|---|
| Gate Monitor web+API | TS/Next.js | gate server `gate_web` | VERIFIED DEPLOYMENT | `gate_monitor` (Postgres17, RLS, `gate_app`) | Authoritative for gate/academic/student | README + baseline |
| Gate Monitor worker | Node | `gate_worker` | VERIFIED DEPLOYMENT | `gate_monitor` + Redis | 29 jobs + ops-agent; rate-limit fallback | README |
| Campus OS domain | (same app/DB) | in-repo | VERIFIED IMPLEMENTATION | `org_units`,`facilities`,`academic_regulations`, pgvector | Bridges live dept/gate/hostel rows | migration 20270131000051 |
| Keycloak SSO | Java | `gate_keycloak` + own PG :5433 | VERIFIED DEPLOYMENT | `keycloak` realm `jntuhcej` | Central identity | baseline |
| Ollama (qwen2.5:3b) | Go | host systemd (user `ollama`) | VERIFIED DEPLOYMENT (broken bind) | model files | concurrency 1, mem cap 2.6/3.0G | baseline §5 |
| LLM proxy | Node | `gate_llm_proxy` :8080 | running, **target broken** | — | Egress allowlist only | baseline §5 |
| AUTOPILOT | Rust | `gate_autopilot` :8401 | VERIFIED DEPLOYMENT | `autopilot_runtime` (missions, outbox) | Separate DB + scoped role | baseline |
| Prometheus/Alertmanager/cAdvisor/node-exporter | Go | `:9090/9093/9100/8080` | VERIFIED DEPLOYMENT | local TSDB | Per-project | baseline |
| Grafana/Loki/Alloy/Prom (mon_*) | — | tailnet :3001 | VERIFIED DEPLOYMENT | loki volume | Read-only scrape | baseline |
| Falco | eBPF | compose security | VERIFIED DEPLOYMENT | — | Runtime threat detection | compose/security |
| UniversityOS FastAPI | Python 3 | `/root/universityos` | NOT RUNNING | own `universityos` DB (planned) | Control plane | PARTIAL |
| UniversityOS Rust memory | Rust | embedded | NOT RUNNING | — | Tenant/scope retrieval | PARTIAL |
| UniversityOS Rust policy | Rust | embedded | NOT RUNNING | — | Deny-by-default | PARTIAL |
| UniversityOS model-gateway | Python/Rust | embedded | NOT RUNNING | — | Bounded inference | PARTIAL |
| UniversityOS 5 agents | Python | `agents/` | NOT RUNNING | — | Capability-keyed | PARTIAL |
| Sentinella | Go | `/root/sentinella` | VERIFIED DEPLOYMENT | — | System monitor (NOT Sentinel) | baseline |
| Sentinel (security intel) | — | — | **MISSING** | — | — | PROPOSED |
| CEJ OS | Next.js | apps/web (UniversityOS) | NOT RUNNING | — | Human oversight surface | PARTIAL |

Counts: ~13 services in the live stack. New UniversityOS footprint target: 6 logical components
(FastAPI, worker, Rust mem, Rust policy, model-gateway, web) under one Compose project.

# UniversityOS — Deployment Model

Version: 1.0 (frozen)

## Three Deployment Profiles

### Profile A — Development (isolated)
Single machine: UniversityOS Compose project + isolated PostgreSQL + isolated Redis + Ollama. Used for all implementation and testing. No connection to Gate Monitor data.

### Profile B — Initial institutional (target for JNTUHCEJ)
One Debian 13 server hosting:
- **Central control plane**: web, AUTOPILOT API, worker, model gateway (local Ollama), policy engine, memory engine — all in a dedicated Compose project (`universityos`).
- **Data plane**: logically isolated PostgreSQL database/credentials (never the `gate_postgres` container or its credentials); isolated Redis namespace with separate ACL credentials.
- **Institutional edge**: outbound-initiated encrypted connectivity (Tailscale or secured private tunnel) from the institution. No public DB ports; no public worker management interfaces.
- **Existing institutional systems** (Gate Monitor, academic portals, email) remain authoritative; UniversityOS integrates via read-only connectors by default.

### Profile C — Enterprise (future)
Multiple edge clusters, dedicated institutional databases, HA PostgreSQL, distributed worker pools. Only introduced when measurements justify it. No Kubernetes initially.

## Isolation Guarantees (Gate Monitor)

- Separate Compose project, separate Docker network, separate `.env` file, separate credentials.
- UniversityOS deployment must not: restart/rebuild Gate Monitor containers, modify Gate Monitor schema or configuration, open public ports, or consume unbounded host resources.
- Model inference (Ollama) is capped by systemd `MemoryHigh=2.6G / MemoryMax=3G`; UniversityOS services carry their own memory limits.
- Observability reuses existing Prometheus/Grafana/Loki where compatible (read-only scrape targets), without altering their configuration.

## Version Compatibility & Upgrades

- Explicit API/schema versioning (`/api/v1`, schema `1.0`).
- Workers register with the central plane reporting their version; the plane refuses incompatible task payloads and reports the reason.
- Upgrades: rolling, non-destructive migrations only; rollback procedure documented and tested (Phase 8).

# ADR-003: Hybrid Deployment

- **Status**: Frozen (accepted 2026-11-28)
- **Decision**: Hybrid deployment — a central control plane plus institution edge execution. Initial deployment runs on the existing Debian 13 server via an **isolated** Docker Compose project. Institutional edge connectivity is **outbound-initiated** and encrypted (Tailscale/private tunnel). No public database ports.
- **Consequences**:
  - UniversityOS coexists with Gate Monitor on the same host but in a separate Compose project, network, env file and credentials. Deployment must never restart, rebuild or reconfigure Gate Monitor.
  - Existing PostgreSQL/Redis/observability infrastructure is reused where safe, with logically isolated databases, namespaces and scoped credentials.
  - Scales to multi-edge deployment later without changing the control plane.
- **Alternatives considered**: Single centralized deployment only (rejected — institutions keep sensitive data on-prem); per-institution full codebases (rejected — SaaS reusability requirement).

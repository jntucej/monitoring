# ADR-001: Rust Core

- **Status**: Frozen (accepted 2026-11-28)
- **Decision**: Use Rust for resource-sensitive, deterministic infrastructure: the memory engine, context manager, policy gateway and event processing. TypeScript owns the web app; Python owns AI orchestration and connectors.
- **Consequences**:
  - Rust boundary is a **core infrastructure** boundary: deterministic context processing, token budgeting, policy enforcement, tenant-aware retrieval enforcement, efficient event handling.
  - No storage engine is created in Rust — PostgreSQL remains the authoritative store; Rust reads/writes it via client.
  - The platform is not rewritten in Rust; only efficiency-critical, correctness-critical components are.
- **Alternatives considered**: Rust-only backend (rejected — development complexity without proportional benefit); all-Python (rejected — memory safety and deterministic policy enforcement requirements).

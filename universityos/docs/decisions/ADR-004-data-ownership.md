# ADR-004: Data Ownership

- **Status**: Frozen (accepted 2026-11-28)
- **Decision**: Institutions retain authoritative ownership of their records. UniversityOS PostgreSQL is authoritative for its own domain objects (tasks, memory records, audit, agent registry, workflows, approvals) but is **not** a replacement for institutional ERPs. No second authoritative student or attendance database is created.
- **Consequences**:
  - Integrations are read-only by default with least-privilege, scoped, revocable credentials.
  - Writes to institutional records require explicit institutional authorization and approved workflows with audit.
  - For JNTUHCEJ, authoritative academic rules come from approved institutional documents/systems, not LLM output.
  - Data is tenant-isolated (shared infrastructure with mandatory tenant boundaries; dedicated DB/infrastructure tiers available for larger institutions).
- **Alternatives considered**: UniversityOS as primary institutional DB (rejected — duplicates authority, migration scope unbounded); fully isolated per-institution codebases (rejected — breaks SaaS).

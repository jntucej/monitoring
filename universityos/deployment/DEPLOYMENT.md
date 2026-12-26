# UniversityOS — Deployment Documentation

## Isolation from Gate Monitor

UniversityOS is a **separate Docker Compose project** (`universityos`)
from Gate Monitor (`gate`). It:

- Never restarts, rebuilds, or reconfigures Gate Monitor containers.
- Never modifies Gate Monitor's database schema.
- Integrates with Gate Monitor **read-only via its API** (scoped
  credentials), never by direct schema access.
- Uses an isolated PostgreSQL database, an isolated Redis namespace,
  and a separate network and env file.
- Publishes **no public database ports**.

## Profiles

- **Profile A (development)**: isolated single-host Compose + Ollama.
- **Profile B (initial institutional)**: central control plane on the Debian
  server; institutional edge via outbound-initiated encrypted connectivity.
- **Profile C (enterprise)**: multi-edge clusters, HA Postgres, distributed
  worker pools. Introduced only when measurements justify it.

## Backup and Restore

- Backups are versioned artifacts with checksums.
- Restoration is demonstrated by the `test_backup_and_restore_demonstrated`
  test: create → verify checksum → simulate loss → restore → verify
  byte-identical. A backup is not claimed working until restoration is
  proven.

## Observability

Reuses existing Prometheus/Grafana/Loki where compatible (read-only scrape
targets). UniversityOS services emit structured logs and metrics under
their own namespaces.

## Resource Enforcement

Per-service memory/CPU limits in the Compose file. Model inference is
capped (single model, concurrency=1). Under pressure, inference degrades
first; deterministic functionality is preserved.

## Upgrades

Rolling, non-destructive migrations. Rollback procedure is tested. Workers
report their version; incompatible task payloads are refused with a reason.

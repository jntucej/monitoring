# Data Export

**Status:** PARTIAL — CSV export routes exist for identity/complaints; no institutional "export everything for migration" flow found.

## Export surfaces (evidence)
- Identity audit CSV export: `GET /api/v1/identity/audit/export`.
  - source: `find src/app/api/v1/identity` (route listing); confidence HIGH.
- Complaint export / CSV: the complaints master + host cron retention supports export; `scripts/check-dead-routes` lists some unreferenced export-ish endpoints (audit candidates).
  - source: CREATE TABLE grep (complaint_*); confidence MEDIUM.
- Audit trail is immutable + hash-chained (`audit_events`) — exportable, tamper-evident.
  - source: `docs/PRODUCTION-STACK.md` §10; confidence HIGH.
- Retention / cold-archive: `retention-cold-archive` worker job + `retention_policies` table — moves aged data to cold storage rather than deleting.
  - source: `docs/PRODUCTION-STACK.md` §9; `database/migrations/*` (retention_policies); confidence HIGH.
- Registration retention copies: `registration_retention_copies` table.
  - source: CREATE TABLE grep; confidence HIGH.

## Migration / retirement data movement
- No multi-tenant data-extraction, portability, or "export this institution's data" flow found (single-tenant product).
  - searched: `src/app/api/**` for export/migration/vacate-tenant routes → none; `database/migrations/*` for a data-portability table → none.
  - confidence HIGH that institutional data-export is absent. Recorded in 12-gaps.

## Formats
- Observed export formats: CSV (identity audit), SQL dump (`pg_dump -Fc` backups). No JSON/API bulk-export contract version found.
  - confidence HIGH.

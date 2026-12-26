# UniversityOS — Data Ownership

Version: 1.0 (frozen)

## Authority Model

- **Institutional records belong to the institution.** The university retains ownership of its authoritative records: students, marks, results, finance, HR, attendance.
- UniversityOS is an **intelligence and automation layer**, not a replacement ERP.
- PostgreSQL inside UniversityOS is authoritative for: tasks, audit events, memory records it manages, agent registry, workflows, approvals. It is **not** authoritative for institutional records that already live in existing systems.
- **No second authoritative student or attendance database** is created. Integrations are read-only by default; writes only where an approved workflow and institutional authorization exist.
- Gate Monitor remains authoritative for gate/occupancy data; UniversityOS consumes it via its API (read-only connector), never by direct schema modification.

## Data Classification

| Class | Examples | Handling |
|---|---|---|
| `public` | Institutional announcements | No special restriction |
| `internal` | Circulars, procedures | Tenant-scoped |
| `confidential` | Student records, results, finance | Tenant-scoped + role-restricted + audit |
| `restricted` | Disciplinary, HR-sensitive | Tenant-scoped + named-role + approval |

External model use of `confidential`/`restricted` data is disabled by default and requires explicit institutional authorization with approved data-handling terms.

## Retention & Deletion

- Retention and deletion follow institutional policy and legal obligations (e.g., record retention under applicable regulations; DPDP Act considerations at deployment).
- Memory records carry explicit `expires_at` / retention metadata; deletion is audited.
- Tenant offboarding: data export then verified deletion (Phase 8).

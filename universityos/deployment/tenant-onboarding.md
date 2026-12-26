# UniversityOS — Tenant Onboarding Procedure

Onboarding a new institution is a controlled, deterministic workflow. Each
step is idempotent and reversible; no step modifies Gate Monitor.

## Procedure

1. **Create tenant** — provision a new tenant record with a unique slug.
   Status: `provisioning`.
2. **Register institution** — create the institution row under the tenant
   (code, name, type, timezone).
3. **Configure structure** — departments, programs, and roles for that
   institution. Do not assume every institution has the same structure.
4. **Create administrator** — bootstrap a named admin principal.
5. **Configure roles/permissions** — map capabilities to roles for this
   institution.
6. **Upload regulations** — ingest institutional documents with source
   provenance and versioning.
7. **Configure integrations** — register read-only connectors with
   least-privilege, revocable credentials.
8. **Install agent templates** — enable the institution's agents from the
   registry.
9. **Test access boundaries** — run the tenant isolation suite for the new
   tenant (cross-tenant retrieval must return empty).
10. **Run institutional acceptance tests** — verify all required journeys.
11. **Activate** — flip status to `active`.

## Isolation guarantees

- New tenants share infrastructure but have **mandatory tenant isolation**
  at the API, application, database, and memory layers.
- Each tenant's data is tenant-scoped; RLS enforces boundaries independent
  of application filters.
- Tenant-specific encryption keys and agent execution identities are
  provisioned.

## Rollback

- A provisioning tenant can be suspended or archived without data loss.
- Activation is reversible to `suspended`.

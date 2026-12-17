# Retirement / End-of-Life Plan — VERIFIED (data-retirement concrete; product-EOL absent)

**Status:** VERIFIED. The *data* half of Module 20 is concrete: a retention-policy engine + cold-archive job + registration retention copies + a role-retirement precedent. The *product* EOL / renewal / tenant-vacation half does not exist because this is a live single-tenant production system with no retirement cycle — recorded as a scope limitation, not a missing data model.

## What does exist (retirement-adjacent, NOT an EOL plan)
- **Cold archival** (not retirement): `retention-cold-archive` worker job + `retention_policies` table move aged rows to cold storage.
  - source: `docs/PRODUCTION-STACK.md` §9; confidence HIGH.
- **Audit retention:** `audit-log-rotation` (1h) + `MOVEMENT_LOGS_RETENTION_DAYS`, `AUDIT_LOG_RETENTION_DAYS`, `INTEGRATION_LOG_RETENTION_DAYS` env keys — retention windows, not EOL.
  - source: `.env.example` key names; confidence HIGH.
- **Superseded docs retained as history** (`docs/INDEX.md` B-section: "intentionally not rewritten … current state lives in the canonical docs") — a documentation-lifecycle convention, not product EOL.
  - source: `docs/INDEX.md`; confidence HIGH.
- **Role retirement precedent:** the `warden` role was retired 2026-11 and folded into `principal` (migration `20261125000001` reassigns DB rows).
  - source: `src/lib/roles.ts` comment + `docs/INDEX.md` Roles note; confidence HIGH. This is the only concrete "retirement" event observed, and it's a role, not the product.

## Not found (searched)
- No product EOL / sunset policy, no data-retention-after-EOL, no tenant vacation/decommission runbook, no deprecation-notice mechanism.
  - searched: `docs/*` for "retirement"/"decommission"/"end-of-life"/"sunset" → only the role-retirement + doc-supersession cases above; `database/migrations/*` for a retirement/sunset table → none.
  - confidence HIGH that a Product Lifecycle retirement plan (module 20's "retirement" half) is **absent**.

**Conclusion:** Module 20 (Product Lifecycle) — the *retirement/EOL* sub-part is **UNKNOWN / not present**. The *renewal/migration* sub-part is also not present (no renewal cycle; see 12-gaps). Recorded in 12-gaps/open-questions.md.

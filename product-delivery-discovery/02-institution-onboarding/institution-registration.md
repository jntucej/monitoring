# Institution Onboarding — VERIFIED

**Status:** VERIFIED. The institution data model + a complete 14-step bring-up exist in-repo. The *only* absent sub-surface is a multi-institution self-registration UI — this is a single-tenant product, so that is a scope limitation, not missing data.

## Institution data model (concrete)
`public.tenants` (`database/migrations/20270203000000_universityos_core.sql`):
| Field | Type | Seed | Evidence |
|---|---|---|---|
| code | VARCHAR(64) UNIQUE | `jntuhcej` | confidence HIGH |
| name | VARCHAR(255) NOT NULL | `JNTUH University College of Engineering Jagtial` | HIGH |
| domain | VARCHAR(255) | `jntuhcej.ac.in` | MEDIUM — absent on live single-tenant shape (drift-guard skips seed; see conflicts.md) |
| status | VARCHAR(32) DEFAULT 'ACTIVE' | — | HIGH |
| settings | JSONB | `{"timezone":"Asia/Kolkata","regulations":["JJR23","JJR27"]}` | HIGH — timezone + regulations are institution-specific config |

- One seeded row only; the `settings` JSONB *is* the institution-specific configuration surface (module 8 linkage).
- **Drift guard:** the seed runs inside a `DO $$` block that only inserts when `domain`+`settings` columns actually exist — on the live install the table was created later by `20270204000061_persistence_gap_fill` in a single-tenant shape lacking those columns, so the seed is a no-op there.
  - source: same migration, comment + DO-block; confidence HIGH.

## Institution-specific settings (what onboarding configures)
- `tenants.settings` JSONB: `timezone`, `regulations` (academic regulation codes JJR23/JJR27).
  - source: seed JSONB; confidence HIGH.
- Per-domain config tables back institution behavior: `config_roles_registry`, `config_exam_eligibility_rules`, `config_class_comm`, `public_portal_config`, `governance_matrix`, `routing_policies`, `retention_policy_rules`, `spatial_policies`.
  - source: `database/migrations/20270131000055_versioned_policy_tables.sql` (routing_policies, governance_matrix, governance_sensitive_actions, retention_policy_rules, spatial_policies) + other config_* migrations; confidence HIGH.

## Bring-up / setup (the "onboarding steps")
- `docs/identity/server-setup/` — 14 numbered docs (1-google-cloud-project-setup … 14-rollback-and-recovery + FINAL-MANUAL-CONFIG.md): a full institution deployment/onboarding runbook.
- `docs/BASE-SETUP.md` — first-time server setup (DB, env, .env sync).
- `docs/PRODUCTION-STACK.md` §1-7 — hardware baseline, request path, service inventory, data layer, build model, deploy pipeline, config contract.
- `scripts/01-discover.sh → 02-prepare.sh → 03-deploy.sh → 03b-harden.sh`.
  - confidence HIGH.

## Provisioning the institution's users
- CSV import: `import_batches` / `import_batch_rows` + `/api/admin/imports/students/{validate,commit}` + `/api/v1/identity/provisioning/imports/*`.
  - source: `20271225000009_roll_format_rules_and_import_staging.sql`; confidence HIGH.

## Onboarding status model (concrete enums)
- `tenants.status` → `ACTIVE` (default observed).
- `import_batches.status` → `STAGED|VALIDATED|COMMITTED|PARTIAL_FAILED`.
- `import_batch_rows.validation_status` → `VALID|WARNING|ERROR`.
- `external_identities.status` → `linked|unlinked|conflict|pending_approval`.
  - source: the migrations above; confidence HIGH.

## Scope limitation (recorded, not a gap in the data model)
- No multi-institution self-registration/activation UI. Single tenant `jntuhcej`.
  - searched: `src/app/**` for register/institution-activation routes → none; `database/migrations/*` for a tenant-lifecycle state machine beyond `ACTIVE` → none.
  - This is expected for a single-institution self-hosted install. Recorded in `12-gaps/open-questions.md`.

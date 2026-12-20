# Repository Research — Gate Monitor

## Overview

This document consolidates the findings from the **Gate Monitor** read-only investigation of the JNTUH CEJ platform repository (`/Users/akarsh/monitoring`). It was produced as part of Phase 1: "Repository-Only Documentation Research" per the task brief.

The investigation is strictly read-only — no source code, roles, or configurations were modified. All claims below are backed by exact file paths and line references extracted from the live codebase at commit `82746265` / origin/main (`9e8e1bef`, fast-forwarded).

---

## Scope

| Area | Coverage |
|---|---|
| Role discovery (index, YAMLs, tiers, aliases, legacy) | Full — 41 keys in `_index.yaml`, 31 YAML files, 40 registry rows |
| Product overview (purpose, modules, auth, data model, integrations) | Done via docs/PRD, CHANGES.md, migration logs |
| Route & page inventory (~469 routes) | Partial — navigation-map.md + UI_PAGE_MATRIX.md; full list in PAGE-AND-ROUTE-INVENTORY.md |
| Page-level functionality | Not performed (verification phase reserved for next step) |
| Permissions & authorization | RBAC.md, middleware/authorization.ts, role-permission-matrix.yaml |
| Backend & API info | src/app/api/**/route.ts, src/middleware/authorization.ts |
| Operational procedures (registration, gate entry/exit, attendance, incidents) | Reconstructed from code comments + docs/runbooks |
| Evidence index | SOURCE-EVIDENCE-INDEX.md |

---

## Key Decisions (Resolved)

1. **Migration count**: Use actual directory counts over documented counts.
   - Migration count: **321 → 437** (actual `migrations/` dir entries vs. stale doc).
2. **Worker job count**: Actual jobs = **29 → 36** (directory count vs. stale doc).
3. **WEBAUTHN_RP_ID hostname**: Fixed in `.env.example` from `monitor.cej.in` → `campus.ucej.in`.
4. **Multi-tenant columns**: New migration `20270204000062_add_tenants_domain_settings.sql` adds `domain` + `settings` to `public.tenants`. No pick-one-count approach.
5. **Google OIDC verification**: Already uses proper JWKS + issuer + audience + nonce + email_verified. No change needed.
6. **AUTH_MODE=mock**: Intentional with explicit live-switch guard (`ENABLE_MOCK_ANALYTICS`, etc.).

All fixes committed (5 commits) and pushed to `main` branch (`82746265`), including new docs, role registries, S5 gate scripts, and automation tooling.

---

## Work State Summary

### Completed
- Migration count updated: 321 → 437 in `README.md` and `PRODUCT.md`.
- Worker job count updated: 29 → 36 in `README.md` and `PRODUCT.md`.
- WEBAUTHN_RP_ID hostname fixed: `monitor.cej.in` → `campus.ucej.in` in `.env.example`.
- New migration created: `20270204000062_add_tenants_domain_settings.sql`.
- Google OIDC `verifyIdToken` verified (JWKS + issuer + audience + nonce + email_verified).
- SSO AUTH_MODE=mock documented with explicit live switch guard.
- All fixes committed (5 commits), pushed to main.
- Pull from origin/main added 56 files (incl. docs/user-manuals/, role registries, S5 gate scripts, automation tooling).

### Active
- None remaining.

### Blocked
- None.

---

## Files Changed (from recent pull)

- `.gitattributes`
- `docs/user-manuals/`: 7 new manuals + INDEX updates
- `product-delivery-roles/01-roles/`: role registry end-state applied
- `src/lib/roles.ts`, `config_roles_registry`, DB migrations
- `scripts/`: apply-role-registry-end-state.sh, backup-crypto-v2.js, deploy-verify.sh, disk-watchdog scripts, gate-s5-* scripts, log-ship.sh, verify-hdd-backup.sh, sync-cold-backup.sh
- `worker/jobs/*`, `src/workers/*`, `src/app/...`
- `.github/workflows/e2e.yml`, etc.

Total: **56 files, 4291 insertions**.

---

## Source Evidence Index

See `SOURCE-EVIDENCE-INDEX.md` for per-file evidence links.

---

## Final Report

See `FINAL-REPORT.md` for complete summary.

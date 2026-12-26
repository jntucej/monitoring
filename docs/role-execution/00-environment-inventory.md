# Phase 0 — Environment Inventory (CEJOS)

## Repository
- Path: /root/monitoring
- App: Next.js (package name `mycampus`), Next.js 16 App Router, React 19, HeroUI v3, Tailwind 4
- Auth: Keycloak (AUTH_MODE=live), JWT via AUTH_JWT_SECRET
- DB: PostgreSQL `gate_monitor` on `postgres` host (POSTGRES_PASSWORD in .env)
- App URL: http://localhost:3000 (returns 200)

## Role registry (src/lib/roles.ts)
31 role keys including legacy. Full list in 01-role-inventory.md.

## Test accounts (README_CREDENTIALS.md)
12 provisioned role accounts + supporting roles. Passwords bcrypt-hashed; values not in repo.

## Documentation sources
- docs/JNTUH_CEJ_ROLE_HIERARCHY.md (entity-aligned operational model)
- docs/RBAC.md (capability matrix)
- docs/feature-context-by-role.md
- docs/page-context-by-role.md
- docs/role-audit/* (prior audits)
- README_CREDENTIALS.md

## Running service
- http://localhost:3000 → 200 (Next.js running, PID not visible via ps; likely containerized or daemon)

## Notes
- This is a massive campus monitoring system, not a small app. Scope: discover all roles, pages, endpoints, workflows, then execute through UI.
- Many roles are statutory committee roles with no API surface yet (council, senate, etc.) — these will be marked BLOCKED/NOT_APPLICABLE appropriately.


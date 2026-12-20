# Product Overview — Gate Monitor (`mycampus`)

**Status:** PARTIAL — the repo describes the product well (PRODUCT.md, README.md) but there is no formal Product Catalog, editions, or feature-gating system (see 01-product-catalog/product-modules.yaml and 12-gaps).

## Identity
- Product name: Gate Monitor; package name `mycampus`, version 1.0.0
  - source: `package.json` lines ~1-3 (`"name": "mycampus"`, `"version": "1.0.0"`); confidence HIGH, VERIFIED.
- Tagline: "Campus gate, hostel, academic, mess, and institutional operations platform"
  - source: `PRODUCT.md` §Product; confidence HIGH, VERIFIED.
- Institution: JNTUH College of Engineering Jagtial (CEJ), `campus.ucej.in`
  - source: `PRODUCT.md`, `docs/PRODUCTION-STACK.md` §1 (public hostname), `docs/identity/keycloak-institutional-onboarding.md` A4; confidence HIGH, VERIFIED.
- Status label: "IMPLEMENTED (Production Self-Hosted Stack)" — last verified 2026-11-26
  - source: `README.md` header, `PRODUCT.md`; confidence HIGH, VERIFIED (self-reported).

## Platform facts
- Next.js 16.4.6 App Router, React 19.3.1, TypeScript 5, Tailwind; 467 pages / ~798 API route handlers.
  - source: `PRODUCT.md` §Platform, `README.md`, `docs/INDEX.md`; confidence HIGH.
- PostgreSQL 17 (RLS, 321–430 migrations), Redis ioredis + Lua rate-limit, Node worker (29–35 jobs), llm-proxy + model-runtime, Caddy + Cloudflare tunnel, Prometheus/Alertmanager/Falco.
  - source: `PRODUCT.md`, `README.md`, `docs/PRODUCTION-STACK.md` §3; confidence HIGH. Note migration count drift: README says 321, PRODUCTION-STACK says 409 at commit cce27534, actual dir has 430 — CONFLICT, see 12-gaps/missing-evidence.md.

## Users & roles (29 roles)
- Student, Faculty, Class Advisor/HOD, Principal/VP, Admin/Sysadmin, Operator/Guard, Caretaker/Hostel Manager, Guardian/Parent, Supervisor/Dean/OIE/Exam roles, plus T0 statutory committees (council, senate, board_of_studies, iqac, grievance, …) and legacy `hostel`.
  - source: `PRODUCT.md` §Users & Roles, `src/lib/roles.ts` ROLES registry (confidence HIGH); `docs/JNTUH_CEJ_ROLE_HIERARCHY.md`; `RBAC.md` full capability matrix.
- Warden role removed 2026-11, consolidated into Principal.
  - source: `src/lib/roles.ts` comment, `docs/INDEX.md` Roles note; confidence HIGH.

## Core workflows (shipped)
1. Gate monitoring (scan in/out, live presence, anomaly detection, movement logs)
2. Attendance (faculty marking, lock/condonation, audit trail)
3. Academics (marks, exams, assignments, timetable, disputes)
4. Hostel & mess (occupancy, curfew, menu/stock, handover)
5. Institutional governance (policy versioning, quorum co-sign, escalation, audit)
6. Emergency lockdown
7. Admin operations (RBAC, catalog, integrations, backup)
   - source: `PRODUCT.md` §Core Workflows; confidence HIGH, VERIFIED (self-reported as shipped).

## Shipped key features
- Role dashboards, live analytics wired to real DB, SSE live feed, quorum approvals, policy linter + dry-run + rollback, immutable audit trail, AI OCR/document intelligence.
  - source: `PRODUCT.md` §Key Features; confidence MEDIUM (self-reported; verified presence of policy linter/`withApiChain` in `docs/universityos-gap-report.md` "already exists" table — HIGH for those two).

## Known limitations (from repo)
- No live SSO configured (identity module mock-first).
- Ollama/LLM model path broken on the server (stale bind alias; llm-proxy targets a removed port).
- No git release tags; deploy pipeline has 10 documented gaps (no worker rebuild, no automated rollback, no staging).
  - source: `docs/identity/README.md`, `integrated-university-platform/20_UNRESOLVED_QUESTIONS.md`, `docs/PRODUCTION-STACK.md` §13; confidence HIGH.

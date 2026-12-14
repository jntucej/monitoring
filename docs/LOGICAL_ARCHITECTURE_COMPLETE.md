# Gate Monitor Architecture Master Sheet

Status: pointer document. The architecture is now described across:

| Concern | Document |
|---|---|
| Role consoles + shared kernel (never-fork line) | `docs/CONTRACT.md` (incl. 2026-11-21 Teaching Capability Addendum: action envelope, `POST /api/actions`, binding gate) |
| Identity & Access Management (IAM module: institutional accounts, SSO/Keycloak/Google, sessions, audit; mock-mode boundary + unapplied Postgres migration proposal) | `docs/identity/README.md`, `docs/identity/security.md`, `docs/identity/migration-proposal.md` |
| SSO production design target (Identity Operations Center, Keycloak + Google, 8-step wizard, 17-gate checklist) | `docs/adr/007-sso-identity-operations-center.md` |
| Teaching capability + academic subsystem (design, model, tiers, phases) | `docs/teaching-capability-architecture.md` |
| Container topology (Caddy → web/worker → Postgres 17 / Redis 7) | `docs/SERVER_ARCHITECTURE.md` |
| Self-hosted DB layer (Supabase-compatible Postgres image, manual RLS notes) | `docs/TECH_STACK.md` §5, `docs/MIGRATION.md` (completed) |
| Role/permission workflows + role→stage matrix | `docs/permission-workflow-architecture.md` |
| Autonomous layer (agents, hash-chain audit, 13-job cron) | `docs/AUTONOMOUS_OPERATIONS.md`, `docs/IMPLEMENTATION_BLUEPRINT.md` |
| Per-role flows (mermaid) | `docs/flow/*.mermaid` |
| Rust coexistence core (future authoritative control plane: Axum/Tokio workspace, crate map, frozen security-chain contract) | `rust/README.md`, `rust/contracts/SECURITY_CHAIN.md`, `.agent/ARCHITECTURE.md` |
| Autonomous runtime sidecars (presence-gateway Rust adapter service, autopilot crates, 48-agent manifest seed, 6-view control studio) | `services/presence-gateway/`, `autopilot/`, `docs/AUTONOMOUS_OPERATIONS.md` |
| Governance & closed-loop execution (governance_matrix quorum rules, two-person controls, step_up_quorum channel, HOD one-click + quorum-locked actions, closed-loop execution tables + quorum sign API) | `docs/SECURITY.md` §5, `docs/AUTONOMOUS_OPERATIONS.md`, migrations `20270205000063_hod_os_contract.sql` |
| CSRF posture (per-verb coverage gate, `withIamMutation` guarantee on all IAM mutations, 64-route audit, admin scaffolding context-awareness) | `docs/SECURITY.md` §9, `tests/security/csrf-coverage.test.ts`, `docs/adr/` |
| RBAC canonical matrix (19-role capability map, generated from `src/config/roles/*.ts`) | `RBAC.md` |

All API endpoints have been aligned with this architecture.

## 2026-12-14 update (453 commits: 3cda3dbb → 97e59487)

- **Rust coexistence core landed** — new `rust/` cargo workspace (7 crates:
  gate-domain / gate-rbac / gate-application / gate-infrastructure / gate-events /
  gate-interfaces / gate-ai, Axum + Tokio + Tower + Serde + SQLx). Runs alongside
  the Next.js BFF; the frontend's three-target mode switch (mock / integration /
  production) points at it per-route. `rust/contracts/SECURITY_CHAIN.md` freezes
  the exact 10-step middleware chain the Rust core must reproduce.
- **Autonomous sidecars** — `services/presence-gateway/` (Rust adapters for
  ZKTeco / generic HTTP presence sources) and `autopilot/` crates; 48 logical
  agent manifests seeded (8 divisions × 6); new 6-view autonomous campus
  control studio in the web app; `worker/jobs/registration_provisioning.js`.
- **Governance closed-loop** — `governance_matrix` quorum rules with
  `step_up_quorum` channel, two-person controls (created_by ≠ approved_by),
  HOD one-click actions + quorum-locked meta-actions (modify_rbac etc.),
  closed-loop execution tables + quorum sign API (migration
  `20270205000063_hod_os_contract.sql` and follow-ups).
- **Security hardening** — CSRF coverage gate now per-verb (64 non-identity
  routes audited), every IAM mutation gated behind `withIamMutation` origin
  check, admin scaffolding routes made context-aware, three per-verb CSRF
  gaps closed.
- **Identity / IAM module** — College IAM console, authorized through the
  existing RBAC; deterministic mock scenario + dataset-size engine
  (blueprint §11); 4 role-scoped user-assisted import wizards;
  per-row IMPORT_QUARANTINED outbox emission.
- **Staff layer** — 3-layer `staff_profiles` schema + CRUD + 1-tap
  escalation; staff roster contract tests.
- **UI scale** — ~633 pages with per-page context docs; sysadmin Mission
  Control consolidation (12 workbenches); 3D campus digital twin (MapLibre
  GL); homepage fully derived from backend; token-based styling sweep.
- **SSO / Identity Operations Center baseline** — ADR-007 adopted as the
  design target for the production SSO layer: Keycloak realm `college` +
  Google identity provider, 8-step setup wizard, 17-gate production
  checklist, fixed execution order, three non-negotiable invariants
  (no public registration, no unverified auto-linking, no config
  guessing). Mock IAM module stays unapplied until the live deployment
  exists. See `docs/adr/007-sso-identity-operations-center.md`.
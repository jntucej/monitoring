# UniversityOS + AUTOPILOT — Gap Report (audit-only)

Date: 2026-12-13. Read-only audit of `/Users/akarsh/monitoring` against the
master blueprint. No code written.

## What the blueprint claims is greenfield but already exists

| Blueprint item | Actual location in this repo | Status |
|---|---|---|
| `GET /api/config/catalog` | `src/app/api/config/catalog/route.ts` — live, TTL-cached | Exists |
| `withOutboxTransaction` | `src/lib/kernel/outbox.ts` — writes `domain_outbox`, `deadline_watches`, `audit_trail` in one tx | Exists |
| `domain_outbox`, `processed_events`, `deadline_watches` | `database/migrations/20270203000000_universityos_core.sql` | Exists |
| `policy_versions`, `runtime_profiles`, `governance_matrix`, `form_schemas`, `retention_policies` | `20270131000055_versioned_policy_tables.sql`, `20270131000056_autonomy_reliability.sql` | Exists |
| `roll_format_rules`, `import_batches`, `import_batch_rows` | `20271225000009_roll_format_rules_and_import_staging.sql` | Exists |
| `POST /api/admin/imports/students/{validate,commit}` | `src/app/api/admin/imports/students/` | Exists |
| `GET/POST/PATCH /api/admin/config/roll-formats`, `/test` | `src/app/api/admin/config/roll-formats/` | Exists |
| Course registration engine (`course_offerings`, `student_course_registrations`, `course_prerequisites`) | `20270131000057_course_registration_engine.sql` | Exists |
| `class_sections`, `section_memberships` (course registration sections) | `20271207000002_course_registration_sections.sql` | Exists |
| `agent_registry`, `autopilot_tasks`, `architecture_components` | `20270203000000_universityos_core.sql`, `20270201000058_autopilot_outbox_bridge.sql` | Exists |
| Outbox relay + deadline sweep + retention archival (worker jobs) | `worker/jobs/outbox_relay.js`, `deadline_sweep.js`, `retention_cold_archive.js` | Exists |
| `json-logic-js` dry-run / linter | `src/lib/kernel/policy-linter.ts`, `src/app/api/principal/policy/lint-and-dryrun/route.ts`, `src/app/api/oie/regulations/draft-and-lint/route.ts` | Exists |
| `PressableReadOnlyField` / `FieldDetailDrawer` | `src/components/admin/AdminControlPlane.jsx`, `src/components/principal/PolicyFieldDetailDrawer.tsx` | Exists (admin + principal only) |
| Steward → Owner → Custodian + quorum + `StepUpModal` | `20270131000052_governance_and_facility_seeds.sql`, `20270114000001_new_roles_and_two_person_status.sql`, `20270131000056_autonomy_reliability.sql` | Exists |
| `llm_circuit_open` fallback | `src/lib/kernel/llm-circuit-breaker.ts` | Exists |
| 19 role shells | `(admin)` 97pg, `(approver)` 211pg, `(student)` 67pg, `(operator)` 26pg, `(supervisor)` 27pg, `(mess)` 19pg, `(family)` 2pg, `(ops)` 2pg | Exists (thin: family/ops) |

## What is genuinely missing

### A. New .sql migrations (write, do NOT apply)

| # | Migration name | Content | Rationale |
|---|---|---|---|
| A1 | `20271230000001_staff_profiles.sql` | `public.staff_profiles` with the full 3-layer fields: `staff_id, employee_code, full_name, staff_category (TEACHING/ADMINISTRATIVE/TECHNICAL/HOSTEL_ESTATE_SECURITY/LIBRARY/OUTSOURCED), designation, system_role_key, employment_type, primary_department, desk_unit, block_or_zone, reporting_to_role, reporting_to_staff_id, escalation_sla_hours, delegate_staff_id, delegate_expires_at, shift_or_working_hours, allowed_campus_zones (text[]), map_visibility_mode, vendor_contract_ref, vendor_contract_expires_at, verified_phone, verified_email, emergency_contact, notification_channel, shift_acknowledged_at, self_service_updated_at` + RLS + FKs to `public.users` + audit trigger | No `staff_profiles` table exists today; staff data is scattered in `public.users` + `employee_details` (from `20261019000000_employee_details_optional_metadata.sql`). |
| A2 | `20271230000002_autopilot_agent_manifests.sql` | `public.agent_manifests` (48 logical agent records hydrated from JSONB), `public.policy_verification_runs`, `public.autopilot_steps`, `public.autopilot_waves`, `public.omniroute_usage_ledger` (model-gateway usage + cost; name is historical — the live provider is now local Ollama) | Only `agent_registry` + `autopilot_tasks` exist. No step/wave/manifest/usage-ledger tables. |
| A3 | `20271230000003_form_schemas_renderer.sql` | `public.form_schemas` + seed of `form_schemas` for every role's import UI | Blueprint requires all form surfaces to be JSON-Schema-driven. |
| A4 | `20271230000004_closed_loop_governance_actions.sql` | `public.governance_actions` (StepUpModal + two-person quorum + `PRINCIPAL+SYSADMIN` lock on `governance_matrix` meta-rules) + `public.governance_action_history` | Two-person quorum primitives exist (`20270114000001`), but no unified `governance_actions` table with `quorum_partner_ref` + `policy_version_id` join. |
| A5 | `20271230000005_deadline_watch_seed.sql` | Seed of `deadline_watches` rows for `CURFEW_OVERDUE`, `VISITOR_OVERSTAY`, `SLA_BREACHED` with the 300s / 30m / monotonic hardware guards from the blueprint | `deadline_watches` table exists; seeds are role-specific and absent. |

### B. Backend API routes (TDD: failing test → impl → green)

| # | Route | Method | Purpose | Depends |
|---|---|---|---|---|
| B1 | `/api/admin/staff` | `GET/POST` | 3-layer staff CRUD; `POST` uses `withOutboxTransaction` + emits `STAFF_ONBOARDED` to outbox | A1 |
| B2 | `/api/admin/staff/[id]` | `GET/PATCH/DELETE` | Lock-field inspector reads from `audit_trail` lineage; `PATCH` re-validates with Policy Linter | A1 |
| B3 | `/api/admin/staff/[id]/escalation` | `POST` | 1-tap escalation → creates `governance_actions` row with `assigned_role = reporting_to_role`, quorum = 1 | A1, A4 |
| B4 | `/api/admin/imports/students/commit` | enhance existing | Wrap commit in `withOutboxTransaction`; emit `IMPORT_COMMITTED` + `IMPORT_QUARANTINED` per-row | B1 |
| B5 | `/api/admin/course-registration/auto-group` | `POST` | `submitted_at ASC + cgpa DESC` → upserts `section_memberships` + `course_enrollments`; non-destructive status transitions | A1 (course reg tables) |
| B6 | `/api/governance/actions` | `GET/POST` | Lists + creates StepUpModal-gated actions | A4 |
| B7 | `/api/governance/actions/[id]` | `POST /resolve` | Two-person quorum completion (`PRINCIPAL+SYSADMIN`) | A4 |
| B8 | `/api/agent/manifests` | `GET` | 48 agent manifests (JSONB) | A2 |
| B9 | `/api/autopilot/waves` | `GET/POST` | Wave orchestrator (group of parallel autopilot steps) | A2 |
| B10 | `/api/forms/schemas` | `GET` | Hydrate role-scoped form schemas | A3 |
| B11 | `/api/deadline-watches` | `GET` | Lists open / breached `deadline_watches` | A5 |

### C. UI (TDD: component test → impl → green)

| # | Component / route | Notes |
|---|---|---|
| C1 | `/control-studio` page + 6 views (3D Architecture, Neural Mesh 3D, Agent Mesh, Policy & CI/CD, Task Timeline, Wave Orchestrator) | None exist. `src/app/autopilot/page.tsx` is a stub. |
| C2 | `PressableReadOnlyField` + `FieldDetailDrawer` → shared component (move from `AdminControlPlane.jsx` into `src/components/shared/`) | Currently admin-only. |
| C3 | Role-scoped import wizards: Admin (staff CSV + curriculum PDF + UTR challan), Faculty/HOD/OIE (timetable + CIE + result sheets), Hostel/Ops (room allotment + shift roster), Student/Parent (fee receipt + pass proof) | 4 import wizard shells, one per role group, each gated by `catalog.rbac_capabilities`. |
| C4 | Course Registration Allocation Window toggle + auto-group preview | On HOD + Admin surface. |
| C5 | 19-role global switcher (top-right of every shell) driven by `catalog.rbac_capabilities` | One component. |
| C6 | `/ops` WORKER mobile card (375px, 1-tap Start Task → Photo Proof → PENDING_VERIFICATION) | `(ops)` is thin today. |

## Execution order (sequential, TDD, commit per phase)

1. **Phase 1a — Staff 3-layer schema** → A1 migration + B1–B3 routes + tests → commit `feat(staff): 3-layer staff_profiles schema + CRUD + escalation`
2. **Phase 1b — Closed-loop governance** → A4 + A5 migrations + B6–B7, B11 + tests → commit `feat(governance): governance_actions quorum + deadline watch seeds`
3. **Phase 1c — Autopilot manifests** → A2 + A3 migrations + B8–B10 + tests → commit `feat(autopilot): agent manifests + form schemas + waves`
4. **Phase 2a — Import pipeline hardening** → B4 (existing commit enhanced to `withOutboxTransaction`) + B5 auto-group + tests → commit `feat(import): outbox-guarded student commit + CGPA auto-group`
5. **Phase 3a — Control Studio** → C1 (6 views) + C5 (global switcher) + tests → commit `feat(control-studio): 6 views + role switcher`
6. **Phase 3b — Shared lock-field inspector + role import wizards** → C2, C3, C4, C6 + tests → commit `feat(ui): shared PressableReadOnlyField + 4 role import wizards + worker mobile card`

Each phase: (a) write failing test, (b) minimal impl, (c) `npx tsc --noEmit`, `npx vitest run`, `NODE_OPTIONS=--max-old-space-size=4096 npm run build`, (d) commit. No DB migration is applied to the live DB — all `.sql` files are new and inert until you run them.

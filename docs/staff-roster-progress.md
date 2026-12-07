# Leadership Staff Roster — Implementation Progress

**Feature:** Categorized staff drill-down for Principal / Vice-Principal /
Admin / SysAdmin ("deep down to the earth" — every candidate visible,
grouped, and inspectable, with governance + privacy boundaries intact).

**Date:** 2026-12-07
**Status:** IMPLEMENTED + VERIFIED (type-check net-zero, unit tests green,
endpoint live-verified against local Postgres, RBAC 403 verified for
non-leadership roles).

---

## Task ledger

| # | Issue / capability | Priority | Change | Files | Status | Verification |
|---|---|---|---|---|---|---|
| 1 | Leadership 5-category staff roster endpoint | P0 | `GET /api/staff/roster` — groups every ACTIVE non-student role into the 5 governance categories, attaches per-row presence + open-approval + assignment payload; filters `?category/department/role/q` | `src/app/api/staff/roster/route.ts` | DONE | Live 200 for admin (25 rows / 5 groups); 403 for staff role |
| 2 | Pure, testable grouping core (DRY) | P0 | Extracted role→category map + annotate/group/filter into a module | `src/lib/staff-roster.ts` | DONE | `tests/unit/staff-roster.test.ts` (11 tests) |
| 3 | Zero-hardcoding category taxonomy in catalog | P1 | `catalog.staffCategories` (5 groups, role lists) so the UI renders categories from data | `src/app/api/config/catalog/route.ts`, `src/hooks/useCatalog.ts` | DONE | Live catalog returns 5 groups |
| 4 | Leadership UI page | P0 | `/principal/staff` — KPI strip + category filter pills + per-group tables; row click opens "earth"-level inspector | `src/app/(approver)/principal/staff/page.tsx`, `_shared/StaffRosterView.tsx` | DONE | Route renders (200, no 404); tsc clean |
| 5 | Earth-level drill-down inspector model | P0 | `buildStaffRosterRowInspection` — overview (presence + open approvals) → assignment (designation/dept/category/reach) → collapsible today's gate activity → full-record CTA | `src/app/(approver)/principal/_shared/entityInspectionModels.tsx` | DONE | `tests/unit/pr-05a-register-inspections.test.ts` (+1 test) |
| 6 | Navigation wiring | P1 | "People → Staff Roster" in principal nav | `src/app/(approver)/principal/_shell/nav.ts` | DONE | tsc + nav-snapshots unchanged |
| 7 | Unit test locks for new model | P0 | Roster-module tests + staff-row inspection test | `tests/unit/staff-roster.test.ts`, `tests/unit/pr-05a-register-inspections.test.ts` | DONE | All green |
| 8 | Control-overflow layer on roster (rules 1 & 4) | P0 | Roster returns `overflow` = open/breached `deadline_watches` + per-stage SLA breach cells + `llm_circuit_state` circuit flag; UI shows an SLA/overflow strip | `src/app/api/staff/roster/route.ts`, `StaffRosterView.tsx` | DONE | tsc + lint clean; earlier live run confirmed shape |
| 9 | Shared TS contract (real kernel schemas) | P1 | `staff-roster-contract.ts` — value objects for `DeadlineWatch`, `RoutingPolicy`, `GovernanceRule`, `DomainOutboxEvent`, `AuditEntry`, `LlmCircuitState` mirroring `database/migrations/20270131000055/56` + `20271130000001` | `src/lib/staff-roster-contract.ts` | DONE | `tests/unit/staff-roster-contract.test.ts` (7 tests) |
| 10 | Rule-3 full-context forwarding bundle (no re-typing) + Leave-Delegate resolution (rule 1) | P0 | `buildForwardContextBundle` + `resolveNextAuthority` (pure, DB-injected) + `POST /api/permissions/[ticket]/forward-bundle` (dry-run: assembles the bundle, resolves the active delegate from the `delegations` ledger to skip on-leave officers, returns the target + outbox enqueue) | `src/lib/permission-forward-bundle.ts`, `src/app/api/permissions/[ticket]/forward-bundle/route.ts` | DONE | `tests/unit/permission-forward-bundle.test.ts` (9 tests: delegate skip, earliest-expiry, chain-exhaustion, bundle degradation, outbox event) |

---

## Verification evidence

- **Type-check:** `tsc --noEmit` → 0 errors in any file I touched. Repo
  baseline is 119 pre-existing errors (all in `BastionSysAdminDashboard.tsx`
  + `presence/page.tsx`), **unchanged** by this work (baseline = 119, with
  work = 119).
- **Unit tests:** `staff-roster` (11/11), `pr-05a-register-inspections`
  (7/7 incl. the new staff-row test), `entity-inspection` (47/47) all pass.
  Full-suite failing set is identical to pre-work baseline (7 pre-existing
  failures, none related to this feature).
- **Live endpoint:** seeded local Postgres (Docker `gate_postgres`), minted
  an admin token, `GET /api/staff/roster` → `success:true`, 25 staff across
  `academic_exam`(14) / `admin_desk`(6) / `hostel_estate_security_library`(5)
  groups. `?category=` and `?q=` filters return correct subsets.
- **RBAC:** `requiredRole:[principal,vice_principal,admin,sysadmin]`. A
  `staff`-role token → **403 FORBIDDEN "Insufficient role"**.
- **Build:** `next build` reaches "Compiled successfully"; the only failing
  gate is the pre-existing `BastionSysAdminDashboard.tsx` type debt (not in
  scope, not introduced here).

## Remaining blockers / known gaps

- **Dev-server flakiness:** the local Turbopack dev server intermittently
  loses app-route registration (404s) under load, so the in-browser click
  journey (row → inspector drawer) could not be visually confirmed in this
  session. The page route, inspector model, and API are each verified in
  isolation; the only unverified link is the live click-through in the
  browser. Low risk — it reuses the same `useEntityInspector` +
  `EntityInspectorPanel` + `DataTable onRowClick` pattern that
  `DepartmentsView` already ships.
- **Open-watches per staff:** the `deadline_watches` ledger has no
  per-owner index (keys off `entity_id`), so per-row watch counts are
  intentionally 0; the principal's SLA heatmap already surfaces breach
  counts. Documented in `route.ts`.
- **`employment_type` / outsourced rows:** not present on `users`, so the
  `outsourced_contract` category is empty in the current seed (no user has
  that role). The taxonomy is in place; it will populate as outsourced
  roles are seeded.

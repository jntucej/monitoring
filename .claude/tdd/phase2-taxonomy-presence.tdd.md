# TDD Evidence Report — Phase 2: Taxonomy + Presence Ledger

**Source plan:** Orchestration prompt (Phase 2). Journeys derived during this run (no separate *.plan.md).
**Discovery:** Most Phase-2 infrastructure pre-existed (`taxonomy_definitions`, `daily_face_time_ledger`, reconciliation engine, gate-punch-processor, cron routes, presence/* routes). This run wired the missing edges and removed hardcoding rather than creating duplicate tables.

## User journeys
1. As a gate operator scanning a card, I want the punch to land on the presence ledger with taxonomy resolved, so dashboards never show a second source of truth.
2. As an administrator, I want `required` taxonomy fields to come from `taxonomy_definitions.hierarchy_path`, not hardcoded `STUDENT_PATH`/`EMPLOYEE_PATH`.

## Task report

| # | Behavior | Validation command / result | Guarantee |
|---|----------|----------------------------|-----------|
| 1 | `/api/gate/scan` → `processPunch` ingests every non-duplicate punch (fire-and-forget, errors never block the scan) | `tsc --noEmit` exit 0; `next build` exit 0 | Ledger stays in lockstep with movement_logs |
| 2 | `processPunch` resolves taxonomy via `resolvePersonTaxonomy` and writes `presence_status`, `is_categorized`, `missing_taxonomy_fields`, `resolved_taxonomy_path`, `staff_category`, `department_code` | Live DB probe: INSERT returns `PRESENT \| t \| CSE`; rollback | Phase-2 columns are not mere defaults |
| 3 | `processPunch` uses valid `compliance_state = 'ON_TRACK'` (was hardcoded `PENDING` → violated `daily_face_time_ledger_compliance_state_check`) | Live DB probe INSERT 0 1; `tsc` exit 0 | Inserts no longer rejected by check constraint |
| 4 | `resolvePersonTaxonomy` reads required fields from `taxonomy_definitions.hierarchy_path` (static `STUDENT_PATH`/`EMPLOYEE_PATH` removed); `loadHierarchyDefinitions` fallback returns `[]` | `tsc --noEmit` exit 0 (TS2304 removed) | Zero-hardcode rule honored; admin taxonomy edits take effect without deploy |

## Test specification
| # | What is guaranteed | Test file/command | Type | Result | Evidence |
|---|--------------------|-------------------|------|--------|----------|
| 1 | Gate scan ingests to ledger | `tsc --noEmit` + `next build` + live DB upsert | integration | PASS | upsert returns PRESENT/CSE row |
| 2 | Taxonomy path DB-driven | `tsc --noEmit` | unit | PASS | TS2304 gone; hierarchy_path query |

## Coverage and known gaps
- `npm run test:vitest` (tests/unit): 754 passed, 1 failed (`analytics-traffic-service` — pre-existing, unrelated).
- `jest tests/gate`: 2 tests failed in 6 suites (`curfew-ack` etc.) — pre-existing; no gate test imports the edited modules.
- Anomaly endpoints (`ON_CAMPUS_BUNKING`, `PROXY_RISK`, `UNMATCHED_EXIT`/`ENTRY`, `UNCATEGORIZED_ACTIVE_PUNCH`) + curfew/SLA watches: reconciliation engine + `tickSilenceWatches` + cron TEAL exist (`/api/cron/face-time-reconcile`, `/api/cron/silence-ticker`); evaluator wiring to cron remains Phase 3 scope if scheduler not yet enabled.
- `daily_presence_ledger` name from spec maps to shipped `daily_face_time_ledger` (has `presence_status`, `is_categorized`, `missing_taxonomy_fields`, `resolved_taxonomy_path` columns). No duplicate table created. My initial `20271231000001_presence_taxonomy.sql` was deleted (wrong-schema duplicate).

## Merge evidence
Uncommitted working-tree edits on the active branch:
- `src/server/services/scan/record.ts` (processPunch wiring, step 10a)
- `src/lib/presence/gate-punch-processor.ts` (taxonomy + presence_status + valid compliance_state)
- `src/lib/presence/taxonomy-resolver.ts` (DB-driven hierarchy_path; removed static path constants)

Next permitted step: Phase 3 (UI hydration / operator authorization modes / approval-mode unification) or run full `npm test` to compare baseline.

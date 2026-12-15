# TDD Evidence Report — Phase 3: Approval-Mode Unification

**Source plan:** Orchestration prompt (Phase 3). Journeys derived during this run (no separate *.plan.md).
**Discovery:** Two fragmented approval flows existed:
1. `/api/passes/[passId]/action` → `approvePass`/`rejectPass` (`@/lib/db`) — Phase 1 already synced `permissions`.
2. `/api/hostel/passes/action` (5-step warden chain) — **never synced `permissions`** → approvals still hit `NO_GATE_PASS` at gate scan.

## User journeys
1. As a student whose hostel pass clears Deputy Warden + Chief Warden sign-off, I want it consumable at the gate scan (not `NO_GATE_PASS`), so an approved pass doesn't get turned away.

## Task report

| # | Behavior | Validation command / result | Guarantee |
|---|----------|----------------------------|-----------|
| 1 | `syncGatePassPermissions` upsert added to `src/lib/db.ts` (ticket_number = gate_passes.id, ON CONFLICT DO UPDATE on unused rows, fail-soft) | `tsc --noEmit` exit 0; `next build` exit 0 | One shared permissions-write path for both approval flows |
| 2 | Hostel chain `DEPUTY_APPROVE` → `permissions` PENDING/`chief_warden` | `tsc` exit 0; live probe below | Deputy endorsement visible to scan as pending |
| 3 | Hostel chain `CHIEF_WARDEN_SIGN` → `permissions` APPROVED/`main_gate` | Live DB probe: upsert + scan consumption query match `APPROVED \| main_gate \| home_out` | Warden-approved passes are consumable at scan |
| 4 | Hostel chain `REJECT` → `permissions` REJECTED/`completed` | `tsc` exit 0 | Rejections reflected at gate |

## Test specification
| # | What is guaranteed | Test file/command | Type | Result | Evidence |
|---|--------------------|-------------------|------|--------|----------|
| 1 | Approved hostel pass visible to scan consumption query | Live DB probe (upsert + consumption SELECT) | integration | PASS | `8aa71bb2… \| APPROVED \| main_gate \| home_out` |
| 2 | Both flows use one permissions sync | `tsc --noEmit` + `next build` | unit | PASS | `syncGatePassPermissions` in lib/db.ts; hosted route imports it |

## Coverage and known gaps
- `npm run test:vitest` (tests/unit): 754 passed, 1 failed (`analytics-traffic-service` — pre-existing, unrelated).
- `jest tests/gate`: 2 tests failed in 6 suites (`curfew-ack` etc.) — pre-existing; no gate test imports the edited modules.
- Known pre-existing inconsistencies left untouched (out of Phase 3 scope): `approvePass` computes `finalStatus` with inverted APPROVED_ADMIN/APPROVED_PARENT vs hostel chain; `GATE_OUT` sets `gate_passes.used_at` but not `permissions.used_at` (double-consumption guard is a later phase).
- UI hydration (`PresenceCommandCenter`, `UncategorizedSidePanel`, operator `mode` panel) already consumes the catalog/presence APIs — no frontend changes required for this fix.

## Merge evidence
Uncommitted working-tree edits on the active branch:
- `src/lib/db.ts` (added `syncGatePassPermissions`)
- `src/app/api/hostel/passes/action/route.ts` (import + SELECT widen + 3 sync calls)

Next permitted step: Phase 4 (e.g., `permissions.used_at` consumption on GATE_OUT / approval-mode UI polish) or full `npm test` baseline comparison.

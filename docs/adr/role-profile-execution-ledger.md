# Execution Ledger — Institutional Profile / Position / Hierarchy / Contact System

Machine-readable tracking of U1–U9 per the autonomous execution contract.
Statuses: PENDING, DISCOVERING, IMPLEMENTING, VALIDATING, REPAIRING, BLOCKED, COMPLETED.

**Production boundary:** No production migration executed, no production
service restarted, no production RBAC change. All work is scoped to the
Gate Monitor application repo. DB tables are new and guarded by
"not yet migrated" fallbacks so dev environments without the migration
still return empty envelopes, not 500s.

## Units

| Unit | Title | Status | Files changed | Tests executed | Test result | Repair attempts | Dependencies | Commit |
|---|---|---|---|---|---|---|---|---|
| U1 | Discovery & role reconciliation | COMPLETED | docs/adr/role-profile-audit-u1.md | tsc, role-registry vitest | pass | 0 | — | (audit doc) |
| U2 | Role + position reconciliation (29 keys) | COMPLETED | src/config/roles/*.ts, src/server/policy/routes.ts, src/lib/mock/data.ts | config-roles-golden, cap-resolver | pass | 0 | U1 | eaa820c6, 06829332 |
| U3 | Identity + profile foundation | COMPLETED | src/app/api/profiles/[userId]/route.ts, src/app/profile/[userId]/page.tsx, src/components/profile/ProfilePreviewClient.tsx | profile-positions-hierarchy | pass | 1 (async params) | U2 | e1aa73f1, 917408ba |
| U4 | Position + hierarchy engine | COMPLETED | database/migrations/20271220000003_positions_hierarchy.sql, src/app/api/positions/*, src/app/api/hierarchy/*, src/app/hierarchy/page.tsx, src/components/profile/HierarchyExplorer.tsx | profile-positions-hierarchy | pass | 1 (getParam) | U3 | e1aa73f1, 917408ba |
| U5 | Contact directory | COMPLETED | src/app/api/directory/route.ts, src/app/directory/page.tsx, src/components/profile/DirectoryClient.tsx | profile-positions-hierarchy | pass | 0 | U3 | 917408ba |
| U6 | Role-specific profile configs | COMPLETED | src/config/roles/types.ts, 9 role config files | config-roles-golden | pass | 0 | U2 | 917408ba |
| U7 | Workspace + admin configuration | COMPLETED | src/app/admin/profile-config/page.tsx, src/components/profile/ProfileConfigClient.tsx, src/app/admin/hierarchy/page.tsx, src/components/profile/HierarchyAdminClient.tsx | tsc | pass | 0 | U4 | 917408ba |
| U8 | Application-wide navigation wiring | COMPLETED | src/components/profile/PersonLink.tsx, src/hooks/useNavigation.ts | tsc, browser | pass | 0 | U3,U5 | 917408ba |
| U9 | Integration + regression | COMPLETED | tests/unit/profile-positions-hierarchy.test.ts (10 tests) | vitest | pass | 0 | U1–U8 | 917408ba + this commit |

## Position + occupant write + DELETE (final completion)

| Item | Status | File | Test | Commit |
|---|---|---|---|---|
| POST /api/positions/:id/occupants | COMPLETED | src/app/api/positions/[id]/occupants/route.ts | profile-positions-hierarchy (2 new tests) | this commit |
| DELETE /api/hierarchy/relationships/:id | COMPLETED | src/app/api/hierarchy/relationships/[id]/route.ts | tsc | this commit |
| Position seed data (idempotent) | COMPLETED | database/migrations/20271220000003_positions_hierarchy.sql | — | this commit |
| Admin hierarchy mgmt UI | COMPLETED | src/app/admin/hierarchy/page.tsx + HierarchyAdminClient.tsx | browser | this commit |
| Mock-mode org mutations | COMPLETED | src/lib/mock/fetchShim.ts | browser | this commit |

## Pre-existing failures (NOT introduced by this feature)

These fail identically on clean HEAD (verified via `git stash` + re-run)
and are unrelated to the profile/position/hierarchy work:

- tests/unit/nav-snapshots.test.ts
- tests/unit/usb-backup.test.ts
- tests/unit/rate-limit-u4.test.ts
- tests/unit/principal-experience.test.ts
- tests/unit/api-chain-u7-phase2.test.ts
- tests/unit/validate-body-u5.test.ts
- tests/unit/role-register-faculty-hod.test.ts

Latent pre-existing bug left untouched: src/app/api/admin/people/[id]/route.ts
`getParam` reads the wrong path segment (would need a separate fix).

## Outstanding items (require human decision / out of scope)

- Production migration of 20271220000003 is NOT executed — requires approval.
- `hostel` role is treated as an alias of `hostel_manager` (per U2 decision);
  a standalone `hostel` interpretation remains a documented open question.
- `dean` route target is `/admin` (per user decision "connect dean to admin");
  a dedicated `/dean` academic dashboard is a future item.

## Security invariants verified

- No permission inheritance: reusing OIE/exam-branch/HOD presentation for
  controller/dean configs does NOT grant those roles' permissions. RBAC
  (withAuthorization + per-route role guards) remains authoritative.
- Personal contact fields are never returned by /api/profiles/:userId or
  /api/directory — only official institutional fields.
- Hierarchy create/revoke/delete are admin/sysadmin-only.
- Config is metadata, not an authorization grant.

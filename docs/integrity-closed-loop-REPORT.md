# Integrity Closed Loop — Inbox / Wire / Forward / Uncategorized (Phase B)

Date 2026-12-29. Implements the runtime loop from the spec: roles see their
missing relationships, wire them (verification-driven), forward with context,
and people stay visible in the Uncategorized side-bucket instead of being
silently dropped. No new roles, no new engine, no new hub.

## Endpoints

| Endpoint | Method | Behavior |
| --- | --- | --- |
| `/api/integrity/inbox` | GET | Role+scope-strict "Needs Wiring" inbox: admin/sysadmin/dean/principal = institution; HOD = `owner_scope` ∈ own department (uuid+code); hostel_manager/deputy_warden = supervised blocks (`hostel_rooms.warden_id`); faculty = issues whose entity IS them. Each issue carries `wireable_targets` (what POST /wire accepts; `[]` = forward-only). Bounded pagination. |
| `/api/integrity/uncategorized` | GET | The visible side-bucket: people with OPEN required-relationship issues (I-01/I-03/I-10/I-11), grouped per person with `missing_fields[]` (the rule ids) + first detection. Same scoping as the inbox. |
| `/api/integrity/issues/[id]/wire` | POST | Allowlisted per-rule targets: `department` (I-10/I-04/I-01), `class-enrollment` (I-01/I-02/I-03, upserts canonical `student_details.class_id`), `slot-deactivate` (I-14), `period-create` (I-15). Writes inside `withOutboxTransaction` (domain write + outbox + audit_trail, one ACID commit), then RE-RUNS scoped detectors. `resolved=true` only when the detector is clean — never click-resolve. |
| `/api/integrity/issues/[id]/forward` | POST | Reassign `owner_role`/`owner_scope` with a mandatory context comment (≥10 chars), log a `FORWARDED` ledger event, ping the new owner role via the existing notification bus. |

## Authorization (spec §8)

- `assertCanModifyIssue`: privileged roles pass; everyone else needs
  `issue.owner_role === my role` **and** live scope match (department
  uuid/code, supervised hostel blocks). Receiving a notification grants
  nothing — scope is re-derived from the DB on every call.
- Forward targets validated against the live role registry; the removed
  `warden` role is rejected (caught by test).

## Verification (constraints: no prod writes, no deploys, no services)

- `tsc` clean on all touched files (0 errors).
- Offline vitest: **32/32** (`integrity-wire` 13 + `integrity-domains` 12 +
  `integrity-uncategorized` 7): allowlist, role/scope matrix, phantom-value
  rejection, RESOLVED-flip-only-when-clean, forward rules, bucket grouping +
  scoping (HOD-without-dept reads NOTHING; ownerScopeIn narrows privileged
  views).
- Live read-only re-checks (2026-12-29 evening): prod triggers still exactly
  {users, student_details, faculty_assignments, class_rosters} (8); v2
  migration re-validates clean in a rolled-back transaction; I-11 live
  finding = 15; bucket SQL structurally valid (0 rows pre-first-reconcile,
  expected); `integrity_issues` = 0 rows (ledger awaits first reconcile run).

## The PLANNED roster/presence visibility item — now done

Per the D-002 ruling ("roster queries stay closed"), the fix is an
ADDITIVE side-bucket, never a merge into closed membership:

| Surface | What changed |
| --- | --- |
| `src/lib/integrity/uncategorized.ts` (NEW) | `listUncategorized()` — the ONE shared read for the bucket (required-link rules, per-person grouping, role + `ownerScopeIn` scoping). Route and roster surfaces all use it, so they can never disagree. |
| `GET /api/integrity/uncategorized` | Refactored onto the helper (same response shape). |
| `GET /api/faculty/attendance/roster` | + `uncategorized[]` / `uncategorized_total` beside the closed `students[]`, scoped to the class's department (uuid+code), advisory-only (degrades, never fails the roster). |
| `GET /api/faculty/my-class/[id]` | same additive `uncategorized` side-bucket on the overview. |
| `GET /api/classes/[id]/students` | backward-compatible: bare array by default; opt-in `?include=uncategorized` returns `{students, uncategorized, uncategorized_total}`. |

Presence/occupancy (`/api/occupancy/*`, `me/presence`) read gate-pass /
movement-log state, where an unwired person has NO pass by definition —
surfacing them there would fabricate presence. They stay in the bucket +
inbox (their missing link is the pass/gate binding), which is the honest
state; extending presence reads is NOT claimed.

## Classification

| Requirement | Status |
| --- | --- |
| `GET /api/integrity/inbox` role+scope strict | **TESTED** (offline) · SQL **VERIFIED** read-only |
| `GET /api/integrity/uncategorized` side-bucket | **TESTED + VERIFIED** (shared helper, 7 tests, live dry-run) |
| `POST .../wire` verification-driven, ACID, audit | **IMPLEMENTED + TESTED** (live run BLOCKED on deploy) |
| `POST .../forward` with context + owner ping | **IMPLEMENTED + TESTED** |
| Roster/presence surfaces keep unwired people visible | **IMPLEMENTED + TESTED** for the three roster reads (additive side-bucket, closed membership untouched); presence reads intentionally NOT touched (no fabricated presence) |
| Live end-to-end (deploy + psql mutation → inbox → wire → RESOLVED) | **BLOCKED** on the pending web+worker deploy |

## Role-shell rollout (IntegrityInboxStrip)

The frontend kit now ships as `IntegrityInboxStrip` — a self-hiding,
role-aware top strip (no false "All wired" claim; renders nothing for roles
without an integrity inbox; reuses the shared cached inbox resource, so the
strip + any pill never double-fetch).

Mounted at the shell/layout boundary (no per-page dashboard edits):
- `FacultyShell` — every faculty page
- `ApproverShell` — HOD / hostel_manager / deputy_warden / dean / principal /
  vice_principal / OIE (roles without an inbox auto-hide)
- `AdminShell` — admin surface
- `SysAdminShell` — every sysadmin surface (institution-wide inbox)

The hub + workbench keep their contextual header pill; the strip is the
global affordance.

## Pull/merge + build-blocker fix (2026-12-29, post-merge)

- Pulled remote `main` (3 commits: chat-hub polish, announcement targeting,
  visitor-pass fields) via stash → `git merge --ff-only` → `git stash pop`.
  One real conflict (`ApproverShell.tsx`: remote added ProfileSwitcher + 16
  committee roles + header layout; we added the inbox strip) — resolved by
  keeping BOTH (their header, our strip inside the scroll region).
  `integrity-center.ts` auto-merged (remote improved the I-03 triple-match;
  our hostel-detector column fixes coexist).
- **Build blocker found & fixed:** the remote's new client timetable
  components (`PrincipalWeeklyTimetable`, `VpWeeklyTimetable`) imported
  `toISTDateForCron` from `@/lib/class-session`, whose top-level
  `import { query } from "@/lib/postgres"` dragged `pg` (→ dns/net/tls)
  into the client bundle → `next build` failed with "Module not found:
  Can't resolve 'dns'". Fix: extracted the pure date helpers into
  `src/lib/ist-date.ts` (zero deps); `class-session.ts` now imports from
  there and re-exports (server importers unchanged); both client components
  import the pure module. Scanned the tree: those were the only two
  client-side offenders.

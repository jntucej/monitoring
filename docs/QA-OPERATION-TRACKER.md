# CEJOS QA Operation — Persistent Tracker & Handover

> Last updated: 2026-12-27 (session: universal multi-role QA master prompt)
> This file is the durable handover. Resume from here without repeating completed
> investigation. See §Evidence for commands actually executed.

---

## 0. Hard constraints in force

- **Gate Monitor isolation boundary**: the only running database is
  `gate_postgres` (supabase/postgres:17.6) hosting `gate_monitor`. CEJOS `.env`
  `DATABASE_URL` points at that same DB. **Operator instruction (2026-12-27):
  do not touch the server.** All DB/container interaction is therefore
  BLOCKED. Read-only probes done BEFORE the instruction are recorded in §0.1;
  nothing was written, migrated, restarted, or reset.
- No dev server, no Docker stack, no new services started.
- Testing = static analysis + existing offline test suites only.
- Other agents are concurrently editing shared files
  (`src/lib/agent/toolGateway.ts`, `model-runtime/permission-engine.ts`,
  `src/lib/schemas/bot.ts`). Keep edits additive; re-verify sync after pulls.

### 0.1 Read-only probes performed before the "don't touch" instruction

| Probe | Result |
|---|---|
| `pg_tables` in `gate_monitor` | CEJOS tables present: `users`, `entity_scopes`, `student_details`, `config_navigation`, `audit_logs`, `automation_controls_rearm_requests` |
| `sentinel_rules` table | **DOES NOT EXIST** in live DB → `/api/sysadmin/sentinel/rules` returned 500 even before this session's guard fix (pre-existing defect, separate from authz) |
| `users.role` distribution | student 12, sysadmin 2, faculty 1, hostel_manager 1, operator 1 (17 users, 5 roles) |
| `config_navigation` columns | `role_code, href, label, icon_name, order_num, is_active` — matches the route's query |

---

## 1. Execution tracker

| Category | Status | Notes |
|---|---|---|
| Role discovery | **In progress** | 40 roles in `src/lib/roles.ts`; 32 role configs in `src/config/roles/`; DB CHECK constraint is STALE (missing `dean`, `chief_warden`, 10 committee roles, `controller_examinations`, etc.) |
| Persona creation | **Blocked** | Requires DB writes / seeded users; server off-limits. Structural personas documented in §3 instead. |
| Role authorization | **In progress** | Endpoint authz inventory built (1388 routes). 2 real unguarded routes found + fixed. |
| API testing (static) | **In progress** | `scripts/audit-endpoint-authz.mjs` classifies all routes. |
| API testing (live) | **Blocked** | No server access. |
| Multi-user testing | **Blocked** | Requires live DB + running app. |
| Integration testing | **Pending** | |
| Frontend testing | **Pending** | |
| Workflow testing | **Pending** | |
| Database integrity | **Blocked** | |
| Regression testing | **In progress** | Offline suites runnable; baseline established this session. |

---

## 2. Defect register

### BUG-QA-001: `/api/admin/navigation` world-readable  — VERIFIED (fix tested)

- Severity: **P2** (institutional structure disclosure; no PII, no mutation)
- Affected endpoint: `GET /api/admin/navigation`
- Root cause: route exported a bare `export async function GET` with no auth
  guard and no caller in client code. Leaked admin sidebar surface map
  (role codes, hrefs, labels) to anonymous callers.
- Fix: wrapped with `withAuthorization(handleGet, { requiredRole: ["admin","sysadmin"] })`.
- Files: `src/app/api/admin/navigation/route.ts`
- Tests: `tests/unit/unauthenticated-admin-routes.test.ts` (6 tests, all pass;
  proven non-vacuous by reverting the guard → 2 tests fail).
- Regression: typecheck clean on changed files; eslint clean; `git diff --check` clean.
- Remaining: none for the authz defect. (Route now 401s anonymous callers.)

### BUG-QA-002: `/api/sysadmin/sentinel/rules` world-readable  — VERIFIED (fix tested)

- Severity: **P2** (detection-rule catalog disclosure = attacker recon of which
  anomalies the system watches for)
- Affected endpoint: `GET /api/sysadmin/sentinel/rules`
- Root cause: bare `export async function GET`, no guard, no caller. Siblings
  `/api/sysadmin/sentinel/{incidents,sweep}` both use `withAuthorization`.
- Fix: wrapped with `withAuthorization(...)` (empty options = authenticated
  users only, matching siblings).
- Files: `src/app/api/sysadmin/sentinel/rules/route.ts`
- Tests: same suite as BUG-QA-001.
- **Separate pre-existing defect (NOT fixed, out of authz scope):** the
  `sentinel_rules` table does not exist in the live DB, so this route returns
  500 regardless of auth. Flagged for a migration/seed follow-up.

### BUG-QA-003 (observation, not fixed): unauthenticated config GETs

- `GET /api/config/roles`, `/api/config/navigation`, `/api/config/student-rules`,
  `/api/config/exit-reasons` are rate-limit-only (no auth).
- These are consumed by app-shell hooks (`useRoles`, `useNavigation`,
  `useCampusConfig`) that fetch **without auth headers**. Adding auth would
  break the sidebar/role-resolution for every user.
- Decision: **accepted risk / intentional public surface** (role catalog,
  navigation metadata, student rules are low-sensitivity display config).
  Documented here so it is a reviewed decision, not an oversight. Do NOT
  "fix" by adding auth without also updating the shell hooks + cache logic.

### BUG-QA-004 (RESOLVED by concurrent agent): toolGateway broken

- `src/lib/agent/toolGateway.ts` had **90 tsc errors** from in-progress commit
  `aac401268`. The concurrent agent fixed them (commits `537f902a0`,
  `d96f5d569`, `7d4ffadb1`). Baseline is back to **64** pre-existing errors.
  No action needed from me; recorded for the baseline-jump explanation.

### BUG-QA-005: 17 principal/vice_principal tools missing from chat schema — VERIFIED (fixed)

- Severity: **P2** (dead wiring — tools exist but LLM can never select them)
- Affected: 8 principal + 9 vice_principal read tools.
- Root cause: fully wired into AgentToolIdentity union, ToolAuthorizations, and
  gateway dispatch, but MISSING from `AGENT_TOOL_NAMES` in `src/lib/schemas/bot.ts`.
  The LLM's selectable tool set is driven by that enum → these tools were dead.
- Fix: added all 17 to the enum (type-safe via `satisfies readonly AgentToolIdentity[]`).
- Files: `src/lib/schemas/bot.ts`
- Tests: `tests/unit/role-tool-schema-wiring.test.ts` (21 tests, pass; proven
  non-vacuous by removing one tool → 1 fails).
- Audit tool: `scripts/audit-role-tool-wiring.mjs` now reports 172/172 fully wired.

### BUG-QA-006: `get_change_set` agent tool IDOR — VERIFIED (fixed)

- Severity: **P1** (cross-user sensitive data exposure)
- Affected endpoint: agent tool `get_change_set` (gateway handler `getChangeSet`).
- Root cause: handler called unscoped `getChangeSetById({ changeSetId })` — selects
  a faculty change-set by UUID with NO ownership check. `get_change_set` falls
  through to the broad `AGENT_READ_ROLES` gate (all 40 roles), so ANY authenticated
  user could read ANY faculty member's change-set (proposed attendance/marks
  changes) by guessing a UUID.
- Fix: new ownership-scoped `getChangeSetForOwner({ changeSetId, ownerId })` in
  `src/lib/faculty/changeset.ts` (joins `faculty_change_sets → faculty_missions`,
  requires `faculty_missions.faculty_id = ownerId`); gateway now uses it with
  `ownerId: auth.userId`. Non-owner and missing both return null (no enumeration
  oracle). Unscoped `getChangeSetById` retained for internal callers (confirm
  flow establishes ownership upstream via `getFacultyMission`).
- Files: `src/lib/faculty/changeset.ts`, `src/lib/agent/toolGateway.ts`
- Tests: `tests/unit/changeset-idor.test.ts` (7 tests, pass; proven non-vacuous
  by reverting gateway → 2 fail).

### Open role-gating question → RESOLVED (tightened this session)

The 8 fall-through tools were tightened as follows (all via
`tests/unit/role-tool-gating.test.ts`, 33 tests, proven non-vacuous):

- **Faculty family** (added to `FACULTY_READ_TOOLS`, gate =
  `FACULTY_READ_ROLES`: faculty/hod/dean/vice_principal/principal/admin/sysadmin/
  controller_examinations/addl_controller_*): `get_faculty_missions`,
  `get_pending_actions`, `get_scheduled_sessions`, `get_change_set`.
  These operate on the caller's OWN missions (data-layer ownership-scoped), so
  the faculty family is the correct gate; student/staff/operator/etc. now get a
  clean denial instead of an empty result.
- **Staff family** (new `STAFF_READ_TOOLS` + `STAFF_READ_ROLES` =
  staff/admin/sysadmin, new gate branch in `canInvokeAgentTool`):
  `get_staff_context`, `get_staff_responsibility_summary`.
- **Deliberately left generic** (campus-wide circular data, stay on the broad
  `AGENT_READ_ROLES` fallback): `get_pending_items`, `get_unnoted_circulars`.
  Pinned by a test so they are not accidentally pulled into a role list.

Files: `model-runtime/permission-engine.ts`, `tests/unit/role-tool-gating.test.ts`.
Verification: 67 tests across 4 new suites pass; all 4 role suites green
(staff 23, faculty 30, hod 19, student 22); typecheck 0 errors in my files.

---

## 3. Role inventory (structural — from source, not DB)

Single source of truth: `src/lib/roles.ts` (`ROLES` const, 40 entries).

| Role | Role config exists | Notes |
|---|---|---|
| operator, admin, sysadmin, supervisor, guardian, parent, hod, student, faculty, staff, worker, visitor, learner, caretaker, deputy_warden, hostel_manager, principal, vice_principal, oie, exam_branch, exam_superintendent, mess_incharge, emo | ✅ | |
| dean, chief_warden, controller_examinations, addl_controller_academic, addl_controller_results, addl_controller_automation | ✅ (dean, chief_warden, controller_exams, addl_* ) | entity-aligned (JNTUH CEJ org chart) |
| council, senate, board_of_studies, curricular_advisory, iqac, academic_audit, anti_ragging_committee, grievance_committee, timetable_committee, estate_committee | ❌ no config | T0 statutory committees; registered for governance_matrix/escalation only, "no API route lists them yet" (additive) |
| hostel (legacy) | ✅ | folded, kept for approver-surface compat |

**Role contexts** (not roles — a scope hat, `src/lib/institutional/contracts.ts`):
`administrative, chief_warden, chief_superintendent, academic, examinations,
security, emergency_command`. The principal is ONE user acting under different
contexts; a context never grants authority by itself.

**DB CHECK constraint is STALE**: `database/schema.sql` line 43 lists only the
original 23 roles and is missing `dean`, `chief_warden`, `controller_examinations`,
`addl_controller_*`, and all 10 committee roles. Migrations extend it over time;
schema.sql is not authoritative. (Flagged; not fixed — migration territory.)

**Authorization primitives** (enforcement points):
- `withAuthorization` (`src/middleware/authorization.ts`) — JWT + device binding
  + delegation fallback + role check; auto-guards `/api/admin/*` & `/api/sysadmin/*`.
- `withApiChain` (`src/lib/api-chain.ts`) — auth → rate-limit → CSRF → validate → handler.
- `withMutationGuard` / `withAdminMutation` / `withMessMutation`
  (`src/server/http/mutation-guard.ts`) — chain withAuthorization internally.
- `withIamAuth` / `withIamMutation` (`src/lib/identity/authz.ts`) — identity console.
- `requireCronAuth` (`src/server/http/cron-auth.ts`) — timing-safe CRON_SECRET.
- `requireRole` (`src/lib/authContext.ts`) — manual inline guard.

---

## 4. Endpoint authz inventory (static scan)

Tool: `scripts/audit-endpoint-authz.mjs` (new, read-only, no app imports).
Command: `node scripts/audit-endpoint-authz.mjs --json /tmp/endpoint-authz.json`

| Tier | Count | Meaning |
|---|---|---|
| guarded | 1321 | recognizable auth guard present |
| public_explicit | 2 | `withApiChain({ auth: "none" })` deliberate public |
| ratelimit_only | 23 | rate limit but no auth wrapper (triaged: mostly intentional public status/config/kiosk) |
| unguarded | 30 | no recognizable guard (triaged below) |
| no_http_exports | 12 | route files with no HTTP method export |

**Triage of the 30 "unguarded"** (all manually inspected):
- Intentional public / own-secret: `health`, `health/public`, `health/ecosystem`,
  `brand/logo`, `home/live`, `home/generate`, `campus-boundary`,
  `live-location/share` (signed token), `auth/sso` (OIDC state),
  `auth/bootstrap` (signed token), `auth/_drill/token-short` (DRILL_MODE+secret),
  `bot/telegram-verify` (code), `telegram/webhook` (secret),
  `webhooks/sms` (x-msg91-secret), `webhooks/alertmanager` (bearer, fail-closed),
  `v1/identity/auth/{login/mock,sso/google,sso/keycloak}` (pre-auth by design),
  `ws` (501 stub), `dev/contact` (prodGuard + inline withAuthorization).
- False positives (inline guard the regex missed): `calendar/today`,
  `traits/context`, `preferences`, `preferences/theme` (inline verifyAccessToken);
  `mobile/[...path]` (validateMobileToken); `users/bulk/validate` (POST guarded);
  `sysadmin/drills/rearm*` (inline requireRole); `cases/[id]` (getAuthenticatedUser).
- **Real defects (fixed): `admin/navigation`, `sysadmin/sentinel/rules`** → BUG-QA-001/002.

---

## 5. Evidence (commands actually executed this session)

| Command | Result |
|---|---|
| `node scripts/audit-endpoint-authz.mjs` | 1388 routes; 1321 guarded / 30 unguarded (see §4) |
| `npx vitest run tests/unit/unauthenticated-admin-routes.test.ts` | **6 passed** |
| non-vacuity check (revert nav guard) | 2 failed → guard proven load-bearing; restored → 6 passed |
| `npx vitest run tests/unit/ops-harness-authz.test.ts` | 41 passed (convention reference) |
| `npx tsc --noEmit` (changed files) | 0 errors in my 3 files |
| `npx eslint` (my 3 files) | clean |
| `git diff --check` | clean |

---

## 6. Next steps (resume order)

1. **Unblock live testing** — needs operator decision: either a separate
   CEJOS dev DB (not `gate_monitor`) or explicit authorization to use the
   shared DB read-only. Until then, multi-user / concurrency / workflow /
   DB-integrity phases stay BLOCKED.
2. Follow up BUG-QA-002's sibling defect: `sentinel_rules` table missing →
   needs a migration/seed (database territory; get authorization first).
3. Finish role inventory per-role API mapping (Phase 1C) once live data is
   available, or continue statically from `src/config/roles/*.ts` + route guards.
4. Re-verify `toolGateway.ts` / `permission-engine.ts` / `schemas/bot.ts`
   union-schema-gateway sync after the concurrent agent's WIP lands.
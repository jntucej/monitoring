# Non-Identity CSRF Coverage — Leftover Audit

**Scope:** every state-changing (`POST`/`PUT`/`PATCH`/`DELETE`) route under
`src/app/api/**` that the `check-csrf-coverage.sh` gate does **not** recognize as
CSRF-protected, **excluding** the `/api/v1/identity/*` module (that one is fully
CSRF-gated via `withIamMutation` — see `docs/identity/security.md` §9).

Generated from a live run of `scripts/check-csrf-coverage.sh`. The gate itself is
working as intended: it flags any mutating route that is not wrapped in a
factory that bakes in `assertCsrf` (`withMutationGuard` / `withAdminMutation` /
`withMessMutation` / `withIamMutation` / `withApiChain`) and does not call
`assertCsrf` directly.

---

## 1. What "CSRF-protected" means here

The project's CSRF control is the header-based origin check in
`src/lib/csrf.ts` (`assertCsrf` / `validateCsrf`): it rejects a state-changing
request when `Sec-Fetch-Site` is `cross-site`/`other`, or when `Origin`/`Host`
do not match (or are not on `ALLOWED_ORIGIN(S)`). It is **not** a token scheme.

A route is *protected* only if that check actually runs on the mutating verb.
The gate detects protection two ways:

1. The route is wrapped in a factory that already calls `assertCsrf` —
   `withMutationGuard`, `withAdminMutation`, `withMessMutation`,
   `withIamMutation`, `withApiChain`.
2. The route imports **and** calls `assertCsrf`/`validateCsrf` itself (import
   alone does not count).

`withAuthorization` — the middleware most of these routes use — does
authentication + role/permission gating + rate-limit + device-binding, but it
does **not** run `assertCsrf`. So a route that is role-gated but not CSRF-gated
is still reachable by a cross-site page that reuses the victim's session.
That is the residual risk this audit is about.

---

## 2. Bottom line

| | Count | Auth | CSRF |
|---|:---:|:---:|:---:|
| Mock stubs (hardcoded, no DB) | **32** | none | none |
| Real / DB-backed or auth-gated | **32** | `withAuthorization` / `withRateLimit` / raw | **none** |
| **Total flagged** | **64** | | |

All 64 are **pre-existing** — none were touched by the identity-module work in
this session (verified against the commit graph). They split into two very
different populations, and the right treatment for each is different.

> This table is the **pre-fix snapshot**. All 64 are now closed; see §6 for the
> final gate output and §7 for the three routes whose classification was wrong.

---

## 3. Group A — 32 mock stubs (low real risk, mostly dead surface)

These are placeholder endpoints that return a hardcoded
`items: [ { id:"1", title:"Primary Record", … }, { id:"2", "Secondary Record" } ]`
payload with **no database access and no authentication**. They echo the request
body and report `status:"created"`. They exist so the admin UI has a shape to
render before the real backend was built.

Because they authenticate nothing, they are *less* CSRF-sensitive than the real
routes: there is no privileged write to forge. The risk is (a) they ship as if
they were live functionality, and (b) they are noise that keeps the gate red.

**Files** (all under `src/app/api/admin/`):

```
alumni, anti-ragging-config, assignment-tree,
attendance, attendance/bulk-import, cases, circulars, classes,
complaints/categories, complaints/chains, events, health, kb,
mess/analytics, mess/days, mess/items, mess/today,
occupancy, ops, parents, passes,
profile, profile/appearance, profile/personal, profile/security,
roles, students, students/import, subjects, support, visitors, workers
```

**Do we provide that functionality?** Only a *mock* of it. Each is a 2-record
echo stub. The **real** versions of most of these live elsewhere and are already
CSRF-protected via the recognized factories:

- Real admin CRUD (attendance, students, circulars, …) is handled through
  `withMutationGuard` / `withAdminMutation` routes and the `/api/v1/identity`
  provisioning flow — the stubs are scaffolding, not the live path.
- `/api/admin/staff` was replaced by the real `staff_profiles` CRUD
  (commit `68610e89`), which is the pattern these stubs should follow when they
  are made real.

**Recommended treatment:** either
1. **delete / demote** the stubs that have no live consumer, or
2. **wrap each POST in `withAdminMutation`** when the UI genuinely calls them,
   so they gate the way the real endpoints do.

Do **not** just add `assertCsrf` to an unauthenticated echo stub — that only
paper over it; the bigger issue is that they are unauthenticated at all.

---

## 4. Group B — 32 real routes (the actual CSRF leftovers)

These hit the database or perform a real mutation, and are role-gated by
`withAuthorization` (or `withRateLimit`), but **never run `assertCsrf`**.
A cross-site page that reuses an authorized user's session can drive them.
This is the population worth fixing.

| Endpoint | Verb(s) | Wrapper today | What it does |
|---|---|---|---|
| `admin/staff/harness` | POST | `withAuthorization` (staff) | staff self-service harness write |
| `admin/staff/verify` | POST | `withAuthorization` (staff) | staff verification write |
| `admin/steward/circulars/issue-or-recall` | POST | `withAuthorization` (admin) | issue/recall a circular (real state change) |
| `admin/steward/delegates/activate` | POST | `withAuthorization` (admin) | activate a steward delegate |
| `admin/steward/drafts/lint-and-submit` | POST | `withAuthorization` (admin) | lint + submit a steward draft |
| `admin/steward/harness` | POST | `withAuthorization` (admin) | steward harness write |
| `agent/circular-workflow` | POST | `withAuthorization` (universal+committee) | advance a circular through its workflow |
| `anomalies/[id]/action` | POST | `withAuthorization` | closed-loop anomaly action (governance) |
| `auth/heartbeat` | POST | `withRateLimit` | keep-alive heartbeat (token-verified) |
| `chat/messages/[id]/reactions` | POST | `withAuthorization` | add a reaction — **imports `assertCsrf` but never calls it** |
| `duty-schedule` | POST | `withAuthorization` | create/update a duty schedule |
| `faculty/attendance/take` | POST | `withAuthorization` + `withRateLimit` | faculty takes attendance (real write) |
| `gate/events` | POST | `withAuthorization` + `withActiveShift` | record a gate event (real write) |
| `hierarchy/relationships` | POST | `withAuthorization` | create a relationship |
| `hierarchy/relationships/[id]` | PATCH/DELETE | `withAuthorization` | update/delete a relationship |
| `hod/contents` | POST | **raw, unauthenticated** (corrected — see §7) | HOD content write |
| `hod/schedule` | POST | `withAuthorization` (hod/faculty/admin/sysadmin) | HOD schedule write |
| `hostel-structure` | POST | `withAuthorization` | hostel structure write |
| `muster/start` | POST | `withAuthorization` | activate an emergency muster / lockdown |
| `muster/[id]/checkin` | POST | `withAuthorization` | field check-off for one person |
| `muster/[id]/close` | POST | `withAuthorization` | finalize a muster + compliance report |
| `operator/advanced` | POST | **raw, unauthenticated**, canned response (corrected — see §7) | operator advanced action |
| `operator/location` | POST | `withAuthorization` (operator) | operator location write |
| `positions/[id]/occupants` | POST | `withAuthorization` | set occupants for a position |
| `presence/uncategorized/[id]/categorize` | POST | `withAuthorization` | categorize an uncategorized presence |
| `principal/contents` | POST | **raw, unauthenticated** (corrected — see §7) | principal content write |
| `reconciliation/anomalies/[id]/action` | POST | `withAuthorization` | reconciliation anomaly action |
| `student/security-presence` | POST | `withAuthorization` (student) | student security-presence write |
| `supervisor/feedback` | POST | `withAuthorization` (supervisor/admin/sysadmin/principal) | supervisor feedback write |
| `supervisor/guard-posts` | POST/PATCH/DELETE | `withAuthorization` (supervisor/admin/sysadmin) | guard-post CRUD |
| `admin/actions` | POST | **raw, unauthenticated** (corrected — see §7) | admin maintenance actions, incl. `runMigrationReplay()` |
| `admin/generic` | POST | raw (echo) | generic echo stub (Group A overlap) |

> `admin/generic` is a mock-style echo stub (no DB) but was not caught by the
> "Primary Record" signature, so it sits here; treat it as Group A for cleanup
> and drop it from the CSRF-fix list. `admin/actions` looks like an echo stub
> but actually invokes `runMigrationReplay()` — it belongs in Group B.

**Note on `muster/*`:** activating an emergency muster/lockdown or closing one
is exactly the kind of high-impact mutation the `loop-design` / governance
concerns call out. These are the highest-priority items in Group B.

**Note on `chat/…/reactions`:** this one already *imports* `assertCsrf`
(evidence someone intended to guard it) but the call was never wired in — a
textbook import-only false-negative. The one-line fix is to call
`assertCsrf(req)` at the top of `handlePost`.

---

## 5. Recommended fix strategy

The sanctioned, gate-recognized way to close Group B is to wrap each mutating
verb in the mutation-guard factory (which bakes in `assertCsrf`, rate-limit,
and trusted-header checks) instead of bare `withAuthorization`:

```ts
// before
export const POST = withAuthorization(handlePost, { requiredRole: ["admin"] });

// after
export const POST = withAdminMutation(handlePost);   // or withMutationGuard(handler, { requiredRole: ["admin"] })
```

`withAdminMutation` hard-codes `requiredRole: ["admin","sysadmin"]`; for the
role-specific routes use `withMutationGuard(handler, { requiredRole: [...] })`
so the existing role gates are preserved and `assertCsrf` is added.

For `muster/*` and the anomaly/circular workflow routes, prefer
`withMutationGuard` with a `requiresStepUp` flag where the action is
destructive (matching the governance module's step-up convention).

Group A: prefer **removing or role-gating** the unauthenticated echo stubs over
adding CSRF to them.

---

## 6. Status

**Closed.** `bash scripts/check-csrf-coverage.sh` now reports:

```
Scanned 651 mutation routes (717 state-changing verbs), skipped pre-auth/webhook exemptions.
OK — every state-changing verb is CSRF-protected (or an accepted exemption).
```

The gate is now **per-verb** (`scripts/check-csrf-coverage.mjs`, wrapped by the
`.sh` entry point `test:ci` calls). It resolves each exported verb's statement
plus the local handler functions it references, so a guarded `GET` can no
longer vouch for a raw sibling `POST`. That file-level blind spot hid the last
three routes — see §8.

- **Identity module:** CSRF-gated (28 routes → `withIamMutation`, commit
  `fce4ea38`).
- **Group B (32 real routes):** closed. Each mutating verb was moved from
  `withAuthorization` to `withMutationGuard` / `withAdminMutation` /
  `withMessMutation`, so authN + role are preserved and `assertCsrf` +
  rate-limit + trusted-header checks are added. `faculty/attendance/take`
  keeps its pre-existing rate-limit wrapper and calls `assertCsrf(req)`
  inline instead (no double limiting). Dirty/hereditary verbs on
  `muster/*`, `anomalies/*` and `agent/circular-workflow` also gained
  `requiresStepUp` where the action is destructive.
- **Group A (32 mock stubs):** closed by making them **context-aware** rather
  than by deleting them. Every `admin/*` scaffolding route now exposes a
  `GET` behind `withAuthorization(…, { requiredRole: TIER.ADMIN })` and a
  `POST` behind `withAdminMutation`, and both handlers echo
  `actor: { userId, role }` resolved from the guard's `AuthContext`. The
  previously anonymous `operator/advanced` route is guarded with
  `TIER.OPERATOR`. No route returns unattributed placeholder data any more.

## 7. Post-fix findings (scope corrections)

Wiring the routes surfaced three cases the original audit classified
incorrectly. All three were worse than "missing CSRF" and are now fixed:

| Route | Audit said | Reality | Fix |
|---|---|---|---|
| `hod/contents` POST | `withAuthorization` (hod/faculty) | **raw `export async function POST`, no auth at all** — unauthenticated `INSERT INTO department_contents` | `withMutationGuard` + `requiredRole: ["hod","faculty","admin","sysadmin"]` |
| `principal/contents` POST | `withAuthorization` (principal) | **raw, unauthenticated** `INSERT INTO campus_contents` | `withMutationGuard` + `requiredRole: ["principal","admin","sysadmin"]` |
| `admin/actions` POST | echo stub, no DB | **raw, unauthenticated**, and it calls `runMigrationReplay()` | `withAdminMutation({ requiresStepUp: true })` |

Two further corrections:

- `auth/heartbeat` was on `withRateLimit` (token-verified, idempotent session
  keep-alive). It is now on `withMutationGuard` with the same 40 req/min budget,
  so it gets the same-origin + trusted-header checks without losing its limit.
- `operator/advanced` is a canned-response stub (it never wrote to the DB), so
  it was Group A in substance even though it has no "Primary Record" signature.
  It is now `withAuthorization(…, TIER.OPERATOR)` for reads and
  `withMutationGuard(…, TIER.OPERATOR)` for writes.

High-frequency exception worth remembering: `gate/events` POST is a gate scan,
so its converted guard uses `rateLimit: { maxRequests: 600, windowMs: 60_000 }`
instead of the 60/min default. Any future conversion of a per-scan endpoint
must do the same or legitimate scanning gets throttled.

This document is an audit snapshot. Re-run `bash scripts/check-csrf-coverage.sh`
after any change to regenerate the live list.

## 8. Residual per-verb gaps (closed after §6)

The first pass was audited per verb rather than per file, which surfaced three
routes where **only the read was guarded**. Each is now fixed and pinned by
`tests/unit/csrf-coverage-gate.test.ts`:

| Route | Bug | Fix |
|---|---|---|
| `admin/analytics` POST | raw `export async function POST` — unauthenticated echo write next to an admin-only `GET` | `withAdminMutation(implPost)`, echoes `actor` |
| `notifications/preferences` POST | `withRateLimit(PUT, …)` wrapped the **already-built** `PUT`, so the guard chain (authN + CSRF) was skipped and the handler ran without its `AuthContext` | `withMutationGuard(handlePut, …)` directly |
| `workers/attendance` DELETE | inline `assertCsrf` covered `POST` only; `DELETE` (clears check-in location) sat on bare `withAuthorization` | `withMutationGuard(handleDelete, { requiredRole: ["worker"] })` |

Anti-pattern this establishes: **never wrap an already-exported handler**
(`withRateLimit(GuardedPUT)`). Wrap the implementation and export it once. The
gate now also reports an explicit `csrf: false` on a mutating verb (only the two
exempt auth routes use it).


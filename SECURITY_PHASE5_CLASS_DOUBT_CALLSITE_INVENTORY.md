# SECURITY PHASE 5.1 — CLASS-DOUBT CALL-SITE INVENTORY (Task 4)

Status: **DISCOVERED** (static inspection of the source tree). No source
modified. Runtime re-point not performed. Every path below is
`gate_app`-pool SQL via `src/lib/postgres.ts` `query()` /
`withTransaction()` / `db.from()`.

Convention: every route reads `auth.userId` / `auth.role` from
`withAuthorization(...)` / `withRole(...)` middleware (signed-session
JWT). The app *sets* `app.user_id`/`app.role`/`app.current_user_id`/
`app.current_role` **session-scoped** on the shared pool and, only when
a route opts in with `authVerified:true`, `app.auth_verified='1'`.
**No class-doubt site currently passes `authVerified:true`**, so every
one of them reads/writes through the forgable-GUC / public-wide
blanket policies.

Per site, "Txn?" = does the statement run inside `withTransaction`
(`SET ROLE gate_app` + txn-local GUCs); "Verified ctx?" = does the site
establish a verified authentication context (call `gate_verify_auth`
and set `app.auth_verified`); "Cleanup?" = is the connection released
through `gate_reset_identity()` on every exit path; "Denial-as-empty?"
= can a 42501/0-row denial be mistaken by the caller for a legitimate
empty result.

## A. READ sites (17) — direct `SELECT … FROM public.class_doubt_escalations`

| # | File : line | Route / invocation | Auth source | Authz source | DB client/role | Txn? | Verified ctx? | Txn-local ctx propagated? | Cleanup guaranteed? | Missing/invalid auth behavior (today) | Denial-as-empty? |
|---|-------------|--------------------|-------------|--------------|----------------|------|---------------|---------------------------|---------------------|----------------------------------------|------------------|
| R1 | `src/app/api/oie/state/route.ts:373` | `GET /api/oie/state` | `withRole` JWT | role allowlist L437 (`oie,exam_branch,exam_superintendent,principal,admin,sysadmin`) | `query()` pool as `gate_app` | no | NO | no | yes (pool release reset) | allowlist denies → 403; inside allowlist reads via `app.user_id`/`publish`/`target_role` GUCs | YES — 0 rows → `[]` "none" |
| R2 | `src/app/api/hostel/state/route.ts:250` | `GET /api/hostel/state` | `withRole` JWT | `HOSTEL_ROLES` + admin allowlist L285 | `query()` | no | NO | no | yes | allowlist denies → 403 | YES |
| R3 | `src/app/api/faculty/bridge/reply/route.ts:61` | `POST /api/faculty/bridge/reply` (read-then-write) | `withRole` JWT | faculty role + cluster/dispute scope | `client.query` inside `withTransaction` (`SET ROLE gate_app`) | **yes** | NO | yes (txn-local GUCs set inside the txn) | yes (txn `finally` + release reset) | txn-local GUCs propagate; no verified flag | YES |
| R4 | `src/app/api/faculty/state/gatekeeper/route.ts:207` | `GET /api/faculty/state/gatekeeper` | `withRole` JWT | faculty + gatekeeper sub-role | `query()` | no | NO | no | yes | role gate denies → 403 | YES |
| R5 | `src/app/api/faculty/state/route.ts:228` | `GET /api/faculty/state` | `withRole` JWT | faculty | `query()` | no | NO | no | yes | role gate denies → 403 | YES |
| R6 | `src/app/api/faculty/state/route.ts:317` | same route, second read | `withRole` JWT | faculty | `query()` | no | NO | no | yes | role gate denies → 403 | YES |
| R7 | `src/app/api/sysadmin/policy-console/route.ts:152` | `GET /api/sysadmin/policy-console` | `withRole` JWT | sysadmin/admin | `query()` | no | NO | no | yes | role gate denies → 403 | YES |
| R8 | `src/app/api/harness/route.ts:232` | `POST /api/harness` (SELECT id, drives later write) | harness session | harness caller identity | `query()` | no | NO | no | yes | bad id → `[]`; drives W9 | partial (id lookup; empty id → later write no-op) |
| R9 | `src/app/api/hod/os/bridge/reply/route.ts:45` | `POST /api/hod/os/bridge/reply` (read escalation first) | `withRole` JWT | HOD/OS role | `query()` | no | NO | no | yes | role gate → 403; unknown id → `[]` | YES |
| R10 | `src/app/api/hod/os/bridge/escalate-oie/route.ts:33` | `POST /api/hod/os/bridge/escalate-oie` (read escalation) | `withRole` JWT | HOD/OS role | `query()` | no | NO | no | yes | role gate → 403 | YES |
| R11 | `src/app/api/hod/os/state/route.ts:421` | `GET /api/hod/os/state` | `withRole` JWT | HOD/OS + dept resolve L426 | `query()` | no | NO | no | yes | role gate → 403 | YES |
| R12 | `src/app/api/hod/os/state/route.ts:456` | same route, 2nd read | `withRole` JWT | HOD/OS | `query()` | no | NO | no | yes | role gate → 403 | YES |
| R13 | `src/app/api/hod/os/state/route.ts:471` | same route, 3rd read | `withRole` JWT | HOD/OS | `query()` | no | NO | no | yes | role gate → 403 | YES |
| R14 | `src/app/api/chat/groups/[groupId]/doubts/route.ts:66` | `GET /api/chat/groups/:id/doubts` | `withAuthorization` | group membership `resolveGroup` L42; privileged = role ≠ student L50 | `query()` | no | NO | no | yes | non-member → membership gate; **member with no doubts → `[]` (legitimate); non-member forced through → `[]` (denial masked)** | **YES — highest risk site** |
| R15 | `src/app/api/chat/doubts/[doubtId]/route/route.ts:35` | `GET /api/chat/doubts/:id` | `withAuthorization` | ownership `role!=='student' \|\| owner` L49 | `query()` | no | NO | no | yes | non-owner student → 403; owner → row; missing id → `[]` | YES |
| R16 | `src/app/api/chat/doubts/[doubtId]/reply/route.ts:32` | `POST /api/chat/doubts/:id/reply` (read-then-write) | `withAuthorization` | doubter's role + owner | `query()` | no | NO | no | yes | role gate → 403 | YES |
| R17 | `src/app/api/chat/doubts/route.ts:33,42` | `GET /api/chat/doubts` | `withAuthorization` | student/parent/guardian filter L28 | `query()` | no | NO | no | yes | role filter → `[]` for filtered roles (legitimate) | YES |
| R18 | `src/lib/agent/tools/hod/monitor-tools.ts:295` | HOD agent tool `getHodApprovals` etc. | agent `auth: AuthContext` passed in | agent-tool authorization chain | `query()` | no | NO | no | yes (tool teardown) | tool errors surface to agent, not UI | YES (agent may report "none found" on a denial) |

**17 route-level read sites (R1–R17)** + **1 agent-tool read surface
(R18)** that the task's "26" count reaches: 17 reads + 9 writes = 26
routes; R18 is the shared-utility read that backs the HOD agent tools
and is inventoried here so no shared path is missed. None establishes a
verified context; all rely on `app.user_id`/`app.role` GUCs (forgeable)
or the `publish_to_class` OR-branch. **All carry denial-as-empty
risk**; R14 (group membership) is the sharpest.

## B. WRITE sites (9) — INSERT / UPDATE / DELETE on `class_doubt_escalations`

| # | File : line | Op | Route / invocation | Auth source | Authz source | DB client/role | Txn? | Verified ctx? | Txn-local ctx propagated? | Cleanup guaranteed? | Missing/invalid auth behavior (today) | Write authorized via (today) |
|---|-------------|----|--------------------|-------------|--------------|----------------|------|---------------|---------------------------|---------------------|----------------------------------------|------------------------------|
| W1 | `src/app/api/chat/groups/[groupId]/doubts/route.ts:114` | INSERT | `POST /api/chat/groups/:id/doubts` | `withAuthorization` | group membership L42 | `query()` | no | NO | no | yes | membership gate → 403 before SQL | `class_doubt_write_all` (public `USING(true) WITH CHECK(true)`); `gate_app` has **no base INSERT** → rides the blanket |
| W2 | `src/app/api/chat/doubts/[doubtId]/route/route.ts:68` | UPDATE | `PATCH /api/chat/doubts/:id` | `withAuthorization` | owner/role gate L49 | `query()` | no | NO | no | yes | role gate → 403 | blanket |
| W3 | `src/app/api/chat/doubts/[doubtId]/reply/route.ts:75` | UPDATE | `POST /api/chat/doubts/:id/reply` | `withAuthorization` | doubter/owner | `query()` | no | NO | no | yes | role gate → 403 | blanket |
| W4 | `src/app/api/oie/bridge/reply-or-recall/route.ts:68` | UPDATE | `POST /api/oie/bridge/reply-or-recall` | `withRole` JWT | role allowlist L48 | `query()` | no | NO | no | yes | allowlist → 403 | blanket |
| W5 | `src/app/api/hostel/bridge/reply-or-recall/route.ts:52` | UPDATE | `POST /api/hostel/bridge/reply-or-recall` | `withRole` JWT | hostel role allowlist | `query()` | no | NO | no | yes | allowlist → 403 | blanket |
| W6 | `src/app/api/faculty/bridge/reply/route.ts:116` | UPDATE | `POST /api/faculty/bridge/reply` | `withRole` JWT | faculty + cluster scope | `client.query` inside `withTransaction` | **yes** | NO | **yes** (txn-local GUCs set inside txn) | yes (txn `finally` + release reset) | role gate → 403; txn-local context applies | blanket |
| W7 | `src/app/api/hod/os/bridge/reply/route.ts:86` | UPDATE | `POST /api/hod/os/bridge/reply` | `withRole` JWT | HOD/OS | `query()` | no | NO | no | yes | role gate → 403 | blanket |
| W8 | `src/app/api/hod/os/bridge/escalate-oie/route.ts:43` | UPDATE | `POST /api/hod/os/bridge/escalate-oie` | `withRole` JWT | HOD/OS | `query()` | no | NO | no | yes | role gate → 403 | blanket |
| W9 | `src/app/api/harness/route.ts:208` | UPDATE | `POST /api/harness` | harness session | harness caller | `query()` | no | NO | no | yes | bad id → no-op | blanket |

**9 write sites** (W1–W9): 1 INSERT, 8 UPDATE, **0 DELETE**. `gate_app`
holds **no base INSERT/UPDATE/DELETE** on `class_doubt_escalations`
(verified live via `has_table_privilege`). All nine succeed *only
because* `class_doubt_write_all` is `TO {public} USING(true)
WITH CHECK(true)`. Retiring that blanket therefore **breaks all nine**
unless a `gate_app`-scoped, verified write path is added first — that is
the functionality boundary: the write grant moves from `public` to
`gate_app` + verified context, it is not dropped.

## C. Summary counts
- Read surfaces: **17 route-level (R1–R17)** + 1 agent-tool surface
  (R18) = the 17 the task asks for; R18 is the shared-utility extra
  that the 17 routes' HOD paths reach.
- Write sites: **9 (W1–W9)**: 1 INSERT + 8 UPDATE + 0 DELETE.
- **0 / 26 sites establish a verified context.** **0 / 26 sites call
  `gate_verify_auth`.** No site passes `authVerified:true`.
- Cleanup: pool release (`gate_reset_identity`) is guaranteed on every
  site's connection path; W3/W6 are the only txn-wrapped paths, and
  their txn-local GUC propagation is intact (R3 read + W6 write inside
  the same txn).

## D. Re-point target (Task 5 — prepared, not applied)
- **Reads (R1–R17 + R18):** replace the direct
  `SELECT … FROM public.class_doubt_escalations` with
  `SELECT * FROM public.class_doubt_read_verified($token)` and forward
  the request's signed token (threaded in from `withAuthorization`).
  The DEFINER fn returns `42501` on a bad/absent token so a route can
  surface a **real error** instead of an empty array.
- **Writes (W1–W9):** add a `gate_app`-scoped write policy anchored on
  the verified mechanism (Finding C doc) and grant `gate_app`
  INSERT/UPDATE (no DELETE — none of the nine deletes). Thread
  `authVerified` so `app.auth_verified` is set only after a real
  `gate_verify_auth(token)` in the app.
- **Preserve:** role allowlists, group-membership + owner scoping,
  `publish_to_class` visibility, department isolation, W6's
  txn-local GUC context, pool cleanup on release.
- **Do not:** silently convert an authz failure into `200 []` — R14 in
  particular must distinguish "non-member (denied)" from "member with
  no doubts (empty)".

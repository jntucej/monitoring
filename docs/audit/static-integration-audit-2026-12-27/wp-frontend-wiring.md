# WP-UI — Frontend Wiring Static Integration Findings

- **Date:** 2026-12-27
- **HEAD at start:** `c1d1e9d86` ("docs: external MCP security implementation evidence report")
- **HEAD drift:** parallel session advanced to `3cf93f43e` ("add role intelligence matrix, CI enforcement, response filter, telemetry") during the audit. That commit is MCP-security work and does **not** touch any file cited below (verified via `git diff --stat c1d1e9d86..3cf93f43e` over cited paths). Working tree audited as-is.
- **Auditor:** WP-UI subagent (static, no-runtime / no-mutation)
- **Status:** COMPLETE (sampled + targeted; breadth via 3 parallel subagents, all defects re-verified against source)
- **Method:** static read-only. Leverages `.wiring-diff.json`, `audit/role_route_matrix.json`, `docs/endpoint-inventory.md`; every flagged item re-verified against live `src/app/api/**/route.ts` exports + consumer read level. No app start, no browser, no commits.

## Envelope contract (root cause of the "RO-envelope" class of bugs)

`src/hooks/useApi.ts` `request<T>()` returns `ApiResponse<T>` where **`data` = the full parsed JSON body** (`useApi.ts:134,142` — it does `res.json()` and returns it; it does NOT unwrap). Consequently:

- Route returning `ok(payload)` (`src/server/http/response.ts:3` → body `{ success:true, data:payload }`) ⇒ payload is at **`res.data.data`**; `res.data.<payloadField>` is `undefined`.
- Route returning raw `Response.json(payload)` ⇒ payload is at **`res.data`**.
- `useApiResource<T>()` / `cachedFetch<T>()` return the full body as `data`; consumers that read `data.data` are correct.

So a consumer is "one level off" **iff** it (a) calls an `ok()`-wrapped route AND (b) reads the payload off `res.data` (one level) instead of `res.data.data`. Nearly all `useApi.request` consumers in this repo read one level (e.g. `res.data.groups`, `res.data.items`), while the routes they call were migrated to `ok()`. This is the systemic mismatch this work package is meant to surface.

---

## 1. Wiring matrix

Legend: status = VERIFIED_STATIC / FAILED_STATIC / NOT_INSPECTED. "Defect" = wrong URL / 405 method-not-exported / 404 no-route / envelope level / dead-action / error+invalidation.

| ID | page / component :line | endpoint called | route handler :line (verbs) | status | defect |
|----|------------------------|-----------------|------------------------------|--------|--------|
| W-01 | `src/components/bot/ExecutiveSmartInbox.tsx:66,69` | GET `/api/executive/ai/inbox` | `api/executive/ai/inbox/route.ts:220` (GET, requiredRole principal/vice_principal/admin/sysadmin) | FAILED_STATIC | **envelope one level off** — route is `ok({role,items,count})`; reads `res.data.items` → undefined → `setItems(undefined)` → crash at `:121` (`items.length`). Principal + VP inbox always empty + panel crash. |
| W-02 | `src/app/chat/page.tsx:81,82` | GET `/api/chat/groups` | `api/chat/groups/route.ts:233` (GET), `ok({groups})` | FAILED_STATIC | **envelope one level off** — `res.data.groups` undefined → groups never load. |
| W-03 | `src/components/shared/GlobalLockdownBanner.tsx:44,48` / `:68,72` | GET `/api/me/active-lockdown` | `api/me/active-lockdown/route.ts:106` (`Response.json({success,data:matches})`) | FAILED_STATIC | **envelope one level off** — reads `res.data` as array; it's `{success,data}` → banner never renders (active lockdown not shown). |
| W-04 | `src/components/bot/FacultySmartInbox.tsx:193-205,235-241` | GET `/api/faculty/ai/mission/[id]`; POST `/api/faculty/ai/marks\|attendance/execute` | `api/faculty/ai/mission/[missionId]/route.ts:11` (`ok({mission,changeSet})`) | FAILED_STATIC | **envelope one level off** — `res.data.mission` undefined → `.id` crash on open; exec check reads transport-level `res.data?.success`, not payload outcome. |
| W-05 | `src/app/(approver)/hod/attendance-sessions/page.tsx:64` | GET `/api/hod/attendance/sessions` | route `ok({date,sessions,live,ended,...})` | FAILED_STATIC | **envelope one level off** — `data?.sessions` undefined → always "No sessions recorded". |
| W-06 | `src/app/(student)/student/emergency/page.tsx:66-73` | POST `/api/security/presence-ping` | `api/security/presence-ping/route.ts:143,155` (`ok({ok,...})`) | FAILED_STATIC | **envelope one level off** — gate reads top-level `data.ok` (undefined; real at `data.data.ok`) → emergency ping always reported as failed. |
| W-07 | `src/app/(admin)/admin/attendance/hierarchy/page.tsx:72-75` | GET `/api/attendance/hierarchy` | `api/attendance/hierarchy/route.ts:286` | FAILED_STATIC | **double envelope** — route returns `ok({success:true,data:{summary,rows,date}})` ⇒ body `{success,data:{success,data:{...}}}`; consumer reads `res.data.data.summary` → undefined → page permanently empty. Fix: route should be `ok({summary,rows,date})`. |
| W-08 | `src/app/(approver)/principal/hierarchy/[id]/page.tsx:54` | GET `/api/hierarchy/relationships?relationship=reports_to` | `api/hierarchy/relationships/route.ts:79` (**POST only**) | FAILED_STATIC | **405** — method not exported; children tree never loads. |
| W-09 | `src/app/(sysadmin)/sysadmin/visitor-tokens/page.tsx:59` | POST `/api/visitor-passes/tokens` | `api/visitor-passes/tokens/route.ts:14` (**GET only**) | FAILED_STATIC | **405** — `saveLimit` dead; limit change never persists. |
| W-10 | `src/components/admin/AdminControlPlane.jsx:3772` | PUT `/api/admin/institutional-configuration` | `api/admin/institutional-configuration/route.ts:140` (**GET only**) | FAILED_STATIC | **405** — "Save Institutional Info" always fails. |
| W-11 | `src/components/bot/BotPanel.tsx:359` | PUT `/api/profile` | `api/profile/route.ts:163,164` (GET, PATCH) | FAILED_STATIC | **405** — should be PATCH; lang-choice never persists (silently swallowed by `.catch(()=>{})`). |
| W-12 | `src/app/(approver)/hod/freeze-status/page.tsx:18` | GET `/api/admin/lockdown/state` | **no route** (siblings: `/api/admin/lockdown`, `/attempts`, `/stream`, `/drill`) | FAILED_STATIC | **404 → fail-open security UI** (see W-13). |
| W-13 | `src/app/(approver)/hod/freeze-status/page.tsx:23` | GET `/api/visitors/freeze` | `api/visitors/freeze/route.ts:49` (**POST only**) | FAILED_STATIC | **405 + fail-open** — both fetches fail open → cards silently show "Cleared"/"Normal" during an active lockdown. |
| W-14 | `src/app/(sysadmin)/sysadmin/autonomous/page.tsx:172,190` | POST+GET `/api/sysadmin/autonomous-monitoring` | **no route** (real: `api/sysadmin/autonomous-cejos/route.ts` GET:136/POST:140, itself unfetched) | FAILED_STATIC | **404** — sweep + 30s poll both dead; also referenced by `useSysadminSystemData.ts:37,108`, `ModulesOverview.tsx:39`, `api/sysadmin/modules/route.ts:39`. |
| W-15 | `src/components/shared/profile/sections.tsx:181` | PATCH `/api/student/commute` | **no route** | FAILED_STATIC | **404** — commute save dead (only `res.ok` check → silent fail). |
| W-16 | `src/components/shared/profile/sections.tsx:311` | PATCH `/api/student/outpass-defaults` | **no route** | FAILED_STATIC | **404** — outpass defaults save dead. |
| W-17 | `src/components/shared/pass/QuotaCard.tsx:37` | GET `/api/student/quota` | **no route** (closest `api/student/pass-profile` GET-only) | FAILED_STATIC | **404** — intentional degrade-to-0, but quota card always shows "unknown". |
| W-18 | `src/components/shared/profile/sections.tsx:106` | GET `/api/documents` | **no route** | FAILED_STATIC | **404** — document list always empty (silent catch). |
| W-19 | `src/components/shared/profile/RecordsSection.tsx:65` | POST `/api/records/me/export` | `api/records/me/route.ts:119` (GET only; no `/export` child) | FAILED_STATIC | **404** — PDF export dead. |
| W-20 | `src/components/parent/ParentConsentInbox.tsx:37` | GET `/api/parent/consent` | **no route**; nearest `api/parents/me/consent/route.ts:73` (POST `{ticket,granted}`) | FAILED_STATIC | **404 + dead action** — inbox silently empty; `handleAction` (`:48-55`) is local-state + toast only, never calls the real `POST /api/parents/me/consent`. Guardian consent approve/decline is unwired. |
| W-21 | `src/components/monitoring/TerminalHeartbeatStrip.tsx:26` | GET `/api/monitoring/heartbeats` | **no `/api/monitoring` tree** | FAILED_STATIC | **404** — heartbeat strip always empty. |
| W-22 | `src/components/chat/StudentGroupChatHub.tsx:231` | GET `/api/chat/doubts?limit=25` | only `api/chat/doubts/[doubtId]/{route,reply}` exist; no list route | FAILED_STATIC | **404** — private doubts vault always empty (graceful). |
| W-23 | `src/app/(approver)/hod/weekly-attendance-dashboard/page.tsx:94` | GET `/api/students/weekly-attendance` | `api/students/weekly-attendance/route.ts:39` (field `daily_records`) | FAILED_STATIC | **field-shape mismatch** — consumer maps `student.dailyRecords` (camel) → `undefined.map` TypeError every load. |
| W-24 | `src/app/(approver)/hod/member/[id]/page.tsx:45` | GET `/api/students?search=…` | `api/students/route.ts:81` (reads `q`, ignores `search`) | FAILED_STATIC | **filter ignored** — full 20-row roster returned; member lookup misses. Silent catch `:55-56`. |
| W-25 | `src/app/(sysadmin)/sysadmin/attendance/page.tsx:60,116` | GET `/api/gate/logs` + `/api/students` | `api/gate/logs`, `api/students` (exist) | FAILED_STATIC | **infinite fetch loop** — `useEffect([date, api])` where `api = useApi()` returns a new object each render (object literal, not memoized) → effect refires every render → 429 rate-limit storm + stuck skeleton. Fix: destructure `const {getHeaders}=useApi()` or add `request` (stable) not `api` to deps. |
| W-26 | `src/app/(sysadmin)/sysadmin/attendance/page.tsx:75` | GET `/api/students` (no limit) | `api/students/route.ts:165` (default limit 20) | FAILED_STATIC | **truncated roster** — present/absent/late stats computed on first 20 students. |
| W-27 | `src/components/admin/AdminControlPlane.jsx:3793-3800` | "Add CIDR" (no fetch) | real target `api/admin/security/ip-allowlist` POST:55 | FAILED_STATIC | **dead action** — local state + toast only; allowlist never written. |
| W-28 | `src/app/(admin)/admin/academic-automation/page.tsx` + `sysadmin/navigation:23` | dynamic `POST /api/academic-automation/${path}`; PUT `/api/admin/navigation` | `api/academic-automation` (POST); `api/admin/navigation` (no PUT; config navigation is PATCH) | NOT_INSPECTED (dynamic) | likely 404/405 on templated path; verify path construction at runtime. |
| W-29 | `src/app/my-passes/page.tsx:60` | GET `/api/me/passes` | `api/me/passes/route.ts:23` (GET, `ok({passes})`) | FAILED_STATIC | **envelope gate wrong** — `if(!res.ok || !data.ok) throw`; body has NO top-level `ok` (it's `ok()`-wrapped `{success,data:{passes}}`) → `!data.ok` always true → page ALWAYS throws "Failed to load passes". Read level `data.data?.passes` (`:61`) is correct; the success gate is the bug. |
| W-30 | `src/components/shared/pass/ExtendPassModal.tsx:50` | POST `/api/permissions/${id}/extend` | `api/permissions/[ticket]/` has NO `extend` child (siblings: amend/forward/escalate/revoke/…) | FAILED_STATIC | **404** — "Extend pass" (used on `student/passes`) posts to a non-existent route → "Extension failed". |
| — | `src/app/(admin)/admin/gates/page.tsx:110` | GET `/api/admin/gates` | `api/admin/gates/route.ts` (raw `{success,data:[]}`) | VERIFIED_STATIC | reads `data.data` (correct); POST `:145` verbs + `locationCode` match; refetch after create `:160` ✓ |
| — | `src/app/(sysadmin)/sysadmin/gates/page.tsx:173,202,220,234` | GET/POST/DELETE `/api/gates` + `/api/gates/[id]` PATCH | `api/gates/route.ts:115-126`, `[id]/route.ts:57-59` | VERIFIED_STATIC | verbs all exported; `json.success` correct level; refetch after mutations ✓ |
| — | `src/app/(admin)/admin/lockdown/page.tsx:87,120,159` | GET/POST/DELETE `/api/admin/lockdown` | `api/admin/lockdown/route.ts:268-289` | VERIFIED_STATIC | verbs exported; reads `body.data`; `load()` after POST/DELETE; step-up 401 handled ✓ |
| — | `src/components/family/FamilyShell.tsx:38,111-116,150` | GET `/api/family/state`; POST `/api/family/consent`,`/pay-dues` | `api/family/{state,consent,pay-dues}/route.ts` (`ok()` wrapped) | VERIFIED_STATIC | raw-fetch reads `j.data` / `.data.note` (correct level) ✓ |
| — | `src/app/(sysadmin)/sysadmin/students/page.tsx:81,150` | GET `/api/parents`, POST `/api/parents/link` | `api/parents` (GET), `api/parents/link` (POST:34) | VERIFIED_STATIC | verbs match; `json.data` correct ✓ |
| — | `src/components/approver/{StageQueuePanel:58,ExamDayPanel:39,ApprovalInbox:45}` | GET/PATCH `/api/permissions[/bulk]` | `api/permissions` (GET/PATCH), `api/permissions/bulk` (PATCH) | VERIFIED_STATIC | verbs exported; `Array.isArray(data?.data)` correct; refetch after approve/deny ✓ |
| — | `src/components/admin/widgets/*` DataFetcher mini-endpoints | `/api/admin/{minidotcluster,...,csvvalidationpreview}` | **no routes** | NOT_INSPECTED | orphan component files (nothing imports `admin/widgets`; live mini widgets come from `sysadmin/kit/sidebar`) → 404 but no runtime impact. |

> Matrix is a representative sample of the 1483 frontend calls / 1387 backend routes in `.wiring-diff.json`. Exhaustive per-route coverage is NOT claimed; see §7.

---

## 2. Orphan surfaces

### 2a. API routes with no frontend consumer (by family, from `.wiring-diff.json` `unreferencedBackendRoutes` = 930, re-checked top families)
Most are server/cron/internal-orchestration endpoints (expected to be unconsumed by the web UI). Notable **inverse** orphans (route exists, zero web consumer):

| family | count (approx) | note |
|--------|----------------|------|
| `agent` / `ai` tool routes | ~120 | invoked only via `executeAgentTool`/MCP, not `fetch` — expected |
| `cron` / `worker` / `autopilot` / `orchestrator` | ~180 | server-driven; no UI consumer expected |
| `reconciliation` / `analytics` | ~60 | dashboard-only; partially consumed |
| `parent` (leaf) | 2 | `/api/parent/now` (GET), `/api/parent/leave/acknowledge` (POST) — zero web consumers |
| `guardian` | 2 | `/api/guardian/verify` (POST), `/api/guardian/links/reverify` (POST) — zero web consumers |
| `sysadmin/autonomous-cejos` | 1 | the *real* autonomous endpoint, itself never fetched (the UI calls the non-existent `autonomous-monitoring`, W-14) |
| `admin/widgets` mini-endpoints | ~9 | orphan components; no routes |

### 2b. UI features with no backend support (frontend-only / dead)
- **Guardian consent inbox** (`ParentConsentInbox.tsx`): GET list 404 (W-20) + approve/decline is local-only, never hits `POST /api/parents/me/consent`. Fully frontend-only.
- **Student commute / outpass-defaults** profile sections (W-15, W-16): save buttons with no backend.
- **Records PDF export** (W-19), **document list** (W-18), **quota card** (W-17): UI with no route.
- **Admin "Add CIDR" allowlist** (W-27): local state only.
- **AdminControlPlane demo actions** (toast-only "Saved"/"Executed"/"Persisted" at `:2323,2802,2846,2881,2969,3113`): no `/api` call in any — misleading persistence claims.
- **Filters the API ignores**: `GET /api/students?search=` (route reads `q`, W-24); sysadmin attendance roster truncation (W-26).
- **Heartbeat strip** (W-21) and **student private-doubts vault** (W-22): UI present, backend route absent.

---

## 3. Navigation & reachability (per segment)

- **`(family)`** — `AUTH: PARENT/GUARDIAN/VISITOR` via client `AuthGuard` (`(family)/layout.tsx`). `FAMILY_NAV` (`_shell/nav.ts`) links `/family` + `/family/passes` — **both routes exist** ✓. Data flows through `FamilyShell` (correct envelope, VERIFIED). Visitor ephemeral pass POST `/api/family/visitor/request` wired ✓.
- **`(operator)`** — `AUTH: OPERATOR/WORKER` (`(operator)/layout.tsx`); `/gate/*` desk uses a bare AuthGuard (no shell) by design. 25 operator + 6 worker pages present. Nav not audited exhaustively; no dead links found in sampled operator surfaces.
- **`(student)`** — 67 pages. `(student)/layout.tsx` is `SakugaPageShell` with **no client AuthGuard**; authorization is enforced only at the API layer (route `requiredRole`). Student surfaces that read `ok()` routes one level off (W-06 emergency, W-15/16/17 profile) are the main risk; pages render but data is absent/wrong.
- **`(approver)`** — sub-shells per role (`principal`, `vice-principal`, `hod`, `deputy-warden`, `hostel-manager`, `staff`, `guardian`, `oie`, `emo`, `caretaker`, `hostel`). Principal/VP hierarchy GET is 405 (W-08). HOD freeze-status is fail-open (W-12/13). HOD weekly dashboard field-mismatch (W-23).
- **`(admin)` / `(sysadmin)`** — institutional-config save 405 (W-10); autonomous-monitoring 404 (W-14); sysadmin attendance infinite loop (W-25) + truncated roster (W-26); visitor-tokens save 405 (W-09).
- **Unreachable (route exists, no nav + no other link):** none definitively proven in this pass; the `(student)`/`(family)` segment trees are all reachable via their shells. `/warden` is an **intentional** 307 → `/principal` legacy redirect (P3, not a defect).
- **Role-gate asymmetries (server allows, UI hides ⇒ P3 notes):**
  - `/api/executive/ai/inbox` allows `admin`+`sysadmin` but the FloatingAgent inbox tab is only rendered for `faculty/principal/vice_principal` → admin/sysadmin can hit the API with no UI affordance (P3).
  - `AuthGuard` path→role inference maps `/exam/superintendent` → `exam_superintendent`, but the actual segment is `/exam-superintendent` → unauthed deep-link falls back to generic `/login` (P3).
  - A **UI button the server does NOT allow** is a P1: none found beyond the 405/404 dead mutations already listed (W-09, W-10, W-15, W-16, W-20, W-27) — those are the concrete "server-unreachable" surfaces.

---

## 4. Findings

### 4a. P0 / P1 (detailed)

- `UI-01 | P0 | FAILED_STATIC | Executive inbox crash (envelope one level off)`
  - Evidence: `src/components/bot/ExecutiveSmartInbox.tsx:69` reads `res.data.items`; `src/app/api/executive/ai/inbox/route.ts:213,217` returns `ok({role,items,count})`.
  - Expected: payload at `res.data.data.items` (or `useApi` unwraps the `ok()` envelope).
  - Observed: `res.data.items` is `undefined` → `setItems(undefined)` → `items.length` throws at `:121` → the whole agent panel crashes; inbox perpetually shows the empty state before the crash.
  - Impact: Principal **and** Vice-Principal executive action inbox (a priority surface) is unusable; crash breaks the FloatingAgent for two leadership roles.
  - Fix: read `res.data.data?.items`; or normalize `useApi` to unwrap `ok()` envelopes and update the ~1 consumer reading two levels (`(admin)/identity/scenarios`).

- `UI-02 | P1 | FAILED_STATIC | Guardian consent inbox unwired (404 + dead action)`
  - Evidence: `src/components/parent/ParentConsentInbox.tsx:37` GET `/api/parent/consent` (no route); `:48-55` `handleAction` is local-only.
  - Expected: list from a real GET endpoint; approve/decline POSTs to `api/parents/me/consent` (`:73`).
  - Observed: inbox silently empty; decisions never persisted.
  - Impact: the guardian/family "Step-2 consent" surface — a priority area — has no backend effect.
  - Fix: add `GET /api/parents/me/consent` (queue) and call `POST /api/parents/me/consent` on action.

- `UI-03 | P1 | FAILED_STATIC | HOD freeze-status fail-open security UI`
  - Evidence: `src/app/(approver)/hod/freeze-status/page.tsx:18` GET `/api/admin/lockdown/state` (no route); `:23` GET `/api/visitors/freeze` (route POST-only, 405).
  - Expected: both resolve; card reflects true lockdown/freeze state.
  - Observed: both fail open → cards always show "Cleared"/"Normal" even during an active lockdown.
  - Impact: security-safety mis-display (operator believes campus is clear).
  - Fix: point to existing `/api/admin/lockdown` (GET) for campus state; freeze read is POST-only so either add a GET status endpoint or use the existing lockdown GET.

- `UI-04 | P1 | FAILED_STATIC | 405 method-not-exported (4 surfaces)`
  - Evidence: W-08 (`GET /api/hierarchy/relationships`, POST-only), W-09 (`POST /api/visitor-passes/tokens`, GET-only), W-10 (`PUT /api/admin/institutional-configuration`, GET-only), W-11 (`PUT /api/profile`, GET+PATCH).
  - Impact: principal children-tree, sysadmin token-limit save, admin institutional-info save, and bot lang-persistence all fail (405).
  - Fix: add the missing verb to each route (or change the client to an exported verb, e.g. `PUT /api/profile` → `PATCH`).

- `UI-05 | P1 | FAILED_STATIC | Sysadmin autonomous-monitoring 404 (5 references)`
  - Evidence: `sysadmin/autonomous/page.tsx:172,190` + `useSysadminSystemData.ts:37,108` + `ModulesOverview.tsx:39` + `api/sysadmin/modules/route.ts:39` all call the non-existent `/api/sysadmin/autonomous-monitoring`; real route is `autonomous-cejos` (itself unconsumed).
  - Impact: autonomous health sweep + 30s poll + control-plane "autonomousMonitoring" slots + modules catalog GET all 404.
  - Fix: rename route back to `autonomous-monitoring`, or update all 5 references to `autonomous-cejos`.

- `UI-06 | P1 | FAILED_STATIC | Student emergency ping always "failed" (envelope)`
  - Evidence: `src/app/(student)/student/emergency/page.tsx:68` checks top-level `data.ok`; route `api/security/presence-ping/route.ts:143` returns `ok({ok,...})` so the real flag is `data.data.ok`.
  - Impact: emergency assistance (a safety-critical student action) is reported as failed even on success.
  - Fix: read `data.data?.ok`.

- `UI-07 | P1 | FAILED_STATIC | Attendance-hierarchy double envelope → empty page`
  - Evidence: `api/attendance/hierarchy/route.ts:286` returns `ok({success:true,data:{summary,rows,date}})`; consumer `admin/attendance/hierarchy/page.tsx:74` reads `res.data.data.summary`.
  - Impact: HOD/admin attendance hierarchy page permanently empty.
  - Fix: route should `ok({summary,rows,date})` (drop the inner `success/data`).

- `UI-08 | P1 | FAILED_STATIC | Weekly-attendance field-shape mismatch → TypeError`
  - Evidence: `api/students/weekly-attendance/route.ts:39` emits `daily_records`; `hod/weekly-attendance-dashboard/page.tsx:94` maps `student.dailyRecords` → `undefined.map`.
  - Impact: dashboard throws on every load; only the toast shows; page broken.
  - Fix: map `student.daily_records`.

- `UI-09 | P1 | FAILED_STATIC | Sysadmin attendance infinite fetch loop`
  - Evidence: `sysadmin/attendance/page.tsx:116` `useEffect(...,[date, api])` where `api = useApi()` is a fresh object each render (not memoized).
  - Impact: `/api/gate/logs` + `/api/students` re-fetched every render → 429 rate-limit storm, stuck skeleton (matches the `useApi.ts:30-35` comment describing the same class of bug).
  - Fix: depend on the stable `request`/`getHeaders` (useCallback-backed), not the `api` object.

- `UI-09b | P1 | FAILED_STATIC | My-Passes page permanently in error (envelope gate)`
  - Evidence: `src/app/my-passes/page.tsx:60` `if(!res.ok || !data.ok) throw`; `api/me/passes/route.ts:23` returns `ok({passes})` → body `{success,data:{passes}}` has no top-level `ok`.
  - Expected: on 200, render `data.data?.passes` (already the correct read at `:61`).
  - Observed: `!data.ok` is always true → the page always throws → "Failed to load passes" for every student on a high-traffic surface.
  - Impact: the `/my-passes` student pass page never shows data (even when the API succeeds).
  - Fix: gate on `res.ok` (or `data.success`), drop the `data.ok` check.

### 4b. P2 / P3 (compact)

| ID | sev | status | title (file:line) |
|----|-----|--------|-------------------|
| UI-10 | P2 | FAILED_STATIC | Chat groups never load — envelope off (`chat/page.tsx:82`). |
| UI-11 | P2 | FAILED_STATIC | Global lockdown banner never renders — envelope off (`GlobalLockdownBanner.tsx:48/72`). |
| UI-12 | P2 | FAILED_STATIC | Faculty mission-detail crash + exec-level read (`FacultySmartInbox.tsx:200-240`). |
| UI-13 | P2 | FAILED_STATIC | Student profile commute / outpass-defaults saves dead (404) (`sections.tsx:181,311`). |
| UI-14 | P2 | FAILED_STATIC | Records PDF export dead (404) (`RecordsSection.tsx:65`). |
| UI-15 | P2 | FAILED_STATIC | Documents list dead (404) (`sections.tsx:106`); quota card always unknown (404) (`QuotaCard.tsx:37`). |
| UI-15b | P2 | FAILED_STATIC | "Extend pass" posts to non-existent `/api/permissions/${id}/extend` → 404 (`ExtendPassModal.tsx:50`, used on `student/passes`); nearest real verbs are `amend`/`forward`/`escalate`. |
| UI-16 | P2 | FAILED_STATIC | Admin "Add CIDR" allowlist dead action (`AdminControlPlane.jsx:3793-3800`). |
| UI-17 | P2 | FAILED_STATIC | `/api/students?search=` filter ignored — route reads `q` (`hod/member/[id]:45`). |
| UI-18 | P2 | FAILED_STATIC | HOD weekly dashboard no error state — renders "0 Students" on failure. |
| UI-19 | P3 | FAILED_STATIC | Admin demo actions toast-only, claim persistence (`AdminControlPlane.jsx:2323,2802,2846,2881,2969,3113`). |
| UI-20 | P3 | FAILED_STATIC | Terminal heartbeat strip 404 (`TerminalHeartbeatStrip.tsx:26`); student doubts vault 404 (`StudentGroupChatHub.tsx:231`). |
| UI-21 | P3 | FAILED_STATIC | Orphan `admin/widgets` mini components hit non-existent `/api/admin/mini*` (no importers). |
| UI-22 | P3 | VERIFIED | Executive-inbox API allows admin/sysadmin but UI tab hides it for them (role-gate asymmetry). |
| UI-23 | P3 | VERIFIED | `/warden` legacy 307 → `/principal` (intentional); `AuthGuard` `/exam/superintendent` path inference misses real `/exam-superintendent` segment. |
| UI-24 | P3 | NOT_INSPECTED | `BotPanel` `PUT /api/profile` — see UI-04/W-11 (P2 if lang-persistence matters, else P3). |
| UI-25 | P3 | FLAG | Secondary (out of wiring scope): `/api/passes/[id]/status` (`PassLiveTracker.tsx:34`) may query `public.permission_requests` while the permissions system uses `public.permissions`; if the table/column is absent the endpoint 500s. Verify table name at runtime. |

---

## 5. Theoretical test cases

| TC | user flow | actor/role | preconditions | expected UI + API behavior | static evidence | runtime req |
|----|-----------|-----------|---------------|---------------------------|-----------------|-------------|
| TC-UI-01 | Open FloatingAgent → Inbox tab | principal | 2+ pending approvals in DB | inbox lists items; no crash | `ExecutiveSmartInbox.tsx:69` reads `res.data.items` (undefined) → `:121` `items.length` throws | RUNTIME_REQUIRED (browser: assert ≥1 card + no React error boundary) |
| TC-UI-02 | Same, as vice_principal | vice_principal | open VP flags | VP queue renders | same crash path (route `ok`-wrapped) | RUNTIME_REQUIRED |
| TC-UI-03 | Approve a guardian consent | parent/guardian | 1 PENDING ward consent | list from real GET; decision POST persists + refetch | `ParentConsentInbox.tsx:37` GET 404; `:48` local-only | RUNTIME_REQUIRED (network: 200 + DB row) |
| TC-UI-04 | HOD views campus freeze status | hod | active campus lockdown | card shows "Frozen", not "Cleared" | `freeze-status/page.tsx:18` GET 404 → fail-open | RUNTIME_REQUIRED (assert card text under active lock) |
| TC-UI-05 | Principal opens hierarchy node | principal | staff with reports | children tree loads | W-08 GET `/api/hierarchy/relationships` 405 | RUNTIME_REQUIRED |
| TC-UI-06 | Sysadmin saves gate token limit | sysadmin | pool exists | limit persisted, toast "Saved" | W-09 POST 405 → "Failed to save limit" | RUNTIME_REQUIRED |
| TC-UI-07 | Admin saves institutional college info | admin | field changed | saved to DB | W-10 PUT 405 → "Save Failed" | RUNTIME_REQUIRED |
| TC-UI-08 | Student taps emergency ping | student | GPS on | success toast | W-06 reads `data.ok` (undefined) → always "failed" | RUNTIME_REQUIRED |
| TC-UI-09 | HOD opens attendance-sessions | hod | sessions recorded | session list | W-05 `data?.sessions` undefined → "No sessions" | RUNTIME_REQUIRED |
| TC-UI-10 | Admin opens attendance-hierarchy | admin/sysadmin | attendance data | summary + rows | W-07 double-envelope → empty | RUNTIME_REQUIRED |
| TC-UI-11 | HOD weekly-attendance dashboard | hod | weekly data present | per-day grid | W-23 `dailyRecords` undefined → TypeError | RUNTIME_REQUIRED |
| TC-UI-12 | Sysadmin attendance page load | sysadmin | gated + students present | stable roster + stats | W-25 infinite loop → 429; W-26 20-row truncation | RUNTIME_REQUIRED (watch network panel) |
| TC-UI-13 | Sysadmin autonomous sweep + poll | sysadmin | services up | sweep result + 30s refresh | W-14 404 on both | RUNTIME_REQUIRED |
| TC-UI-14 | Student saves commute / outpass defaults | student | profile open | persisted | W-15/16 404 → silent fail | RUNTIME_REQUIRED |
| TC-UI-15 | Student records → export PDF | student | records exist | PDF downloads | W-19 404 | RUNTIME_REQUIRED |
| TC-UI-16 | Open chat hub (groups + private vault) | student/faculty | threads exist | groups render; private doubts list | W-02 groups empty; W-22 vault empty | RUNTIME_REQUIRED |
| TC-UI-17 | Family ward + passes (parent) | parent | ward + dues + pass history | pulse + pay-dues + consent approve | `FamilyShell.tsx` VERIFIED (correct envelope) — control case that should PASS | RUNTIME_REQUIRED (regression guard) |
| TC-UI-18 | Global lockdown banner | any authed user | active campus lockdown | banner shows public_message | W-03 reads `res.data` as array → never renders | RUNTIME_REQUIRED |
| TC-UI-19 | Open /my-passes (student) | student | 1+ own passes in DB | pass list renders | `my-passes/page.tsx:60` gate `!data.ok` always true → page always in error | RUNTIME_REQUIRED |

---

## 6. RUNTIME_REQUIRED backlog (browser-level)

Every item in §5 requires a live browser + authenticated session per role; none can be closed statically. Highest-value browser verifications:
1. **TC-UI-01/02** — confirm the Principal/VP FloatingAgent Inbox actually crashes (React error boundary) or renders empty; capture console + network for `GET /api/executive/ai/inbox` (expect 200 with `data.items`, UI reads `data.data.items`).
2. **TC-UI-04** — reproduce fail-open freeze status under a real active lockdown (security-safety).
3. **TC-UI-12** — confirm the sysadmin attendance infinite fetch loop and 429 storm in devtools.
4. **TC-UI-17** — regression control: family surface should pass (correct envelope) and prove the fix direction (unwrapping) is what other surfaces need.
5. **TC-UI-03** — verify the real `POST /api/parents/me/consent` persists, to size the guardian-consent fix.

All of the above: **RUNTIME_REQUIRED** (browser + per-role session + seeded DB). No static evidence can close them.

---

## 7. NOT_INSPECTED within package + why (sampled vs exhaustive)

- **Sampling, not exhaustive.** `.wiring-diff.json` reports 1387 backend routes / 1483 frontend calls (667 dynamic). This pass inspected the **priority high-traffic surfaces** end-to-end (attendance, gate/security dashboards, passes/QR, leave, guardian/family, admin config, sysadmin cron/jobs, executive + faculty agent inbox) plus a representative sample of every role segment. **NOT** every one of the 930 unreferenced routes or 1483 call sites was read.
- **Dynamic/template URLs (667 `unresolvable`) NOT_INSPECTED** — e.g. `POST /api/academic-automation/${path}`, `GET /api/admin/alerts/${id}`; cannot be statically resolved without the runtime values. Flagged UI-28.
- **`admin/widgets` mini endpoints NOT_INSPECTED for runtime impact** (orphan, no importers) — recorded as P3 only.
- **`(ops)`, `(supervisor)`, `(mess)`, `(home)` segment nav not fully traversed** — no defects surfaced in sampled operator/admin surfaces; deeper nav-link enumeration not claimed.
- **MCP / server-action / WebSocket call sites** are out of scope for WP-UI (owned by the MCP work package, `3cf93f43e`).
- **Envelope sweep breadth:** the one-level-off pattern is likely present in more `useApi.request` consumers than the 7 confirmed (W-01..W-07). A full sweep would enumerate every `ok()` route and diff its consumer's read level; only the high-traffic instances were confirmed here.

**Systemic recommendation:** normalize the envelope contract. Either (a) make `useApi.request` unwrap `ok()` bodies (`data = body?.success!==undefined ? body.data : body`) and fix the single two-level reader, or (b) leave `useApi` as-is and add a typed `unwrap<T>()` helper + fix each confirmed consumer (UI-01/05/06/07 + chat/faculty/banner). Option (a) is lower total-change count but touches the hot path; option (b) is surgical and safer for a strict no-mutation audit handoff.

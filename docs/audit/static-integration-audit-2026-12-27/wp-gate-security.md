# WP-GATE — Gate/Security Static Integration Findings

- **Date:** 2026-12-27 · **HEAD at start:** `c1d1e9d86 docs: external MCP security implementation evidence report` (branch `main`) · **Auditor:** WP-GATE subagent (static, no-runtime) · **Status:** COMPLETE
- **Mode:** STRICT NO-RUNTIME. All evidence below is from file reads, grep, and read-only git. No app services started, no DB touched, no source mutated. Vitest not run (would not exercise gate flows without a server) — see §5.

Path deltas vs. work-package anchors: gate core is `/api/gate/{scan,scan/[id],scan/mess,verify-pass,verify-leave-chain,verify-face,verify-thumbprint,events,logs,devices,device-push,stream}` and `/api/gates/{schedule,schedule/current,schedule/[id],[id]}` (gate CRUD/schedule split two trees). Security is nested: `/api/security/shifts/{publish,pending-slots,templates,extra,handover,handover/[id]/accept,[id],...}` (the flat `/api/security/{publish,close,...}` do **not** exist). Supervisor anchors all exist under `/api/supervisor/...`.

---

## 1. Wiring matrix

IDs used in §3/§4. Handler = route file (export line) → primary service/tables → main consumers.

| ID | Surface (route / UI) | Handler file:line | Service / tables | Consumers | Status |
|----|----------------------|-------------------|------------------|-----------|--------|
| G-01 | POST /api/gate/scan | `src/app/api/gate/scan/route.ts:31` | `recordScan` `src/server/services/scan/record.ts` → `process_location_scan` RPC, `movement_logs`, `campus_occupancy`, `permissions` | `(operator)/gate/[gateId]` page, operator kiosk UIs | Guarded (withApiChain, TIER.OPERATOR, CSRF, per-op rate limit) |
| G-02 | GET /api/gate/scan/[id] | `route.ts:188` | `movement_logs` (+corrections) | `/movements/[id]` detail page | **Role list includes parent/guardian — GATE-09** |
| G-03 | PATCH /api/gate/scan/[id] (correction) | `route.ts:198` | `correctScan` `src/lib/db.ts:843` → inserts `movement_logs` is_correction row | movements detail page | **No requiredRole + nullified scope check — GATE-01 (P0)** |
| G-04 | POST /api/gate/scan/mess | `route.ts:170` | withMutationGuard, TIER operator/mess_incharge | mess station UI | Guarded |
| G-05 | GET/POST /api/gate/verify-pass | `route.ts:284/289` | `permissions` (+legacy `location_passes`), `users`, QR HMAC/JWT `src/lib/qr-token.ts` | gate UI pre-scan pass check | Guarded (auth:user; GET no role tier, POST mutation-guard) |
| G-06 | GET /api/gate/verify-leave-chain | `route.ts:74` | `leave_requests` | gate override flow | Guarded (operator..sysadmin) |
| G-07 | POST /api/gate/verify-face | `route.ts:152` | `src/lib/face-match.ts` (external FACE_MATCH_URL), `users.photo`, `isDeviceTypeEnabled` | gate kiosk face verify | Guarded (mutation-guard, operator/admin/sysadmin, 60/min); fail-closed |
| G-08 | POST /api/gate/verify-thumbprint | `route.ts:48` | `verifyThumbprint` `src/lib/db.ts:1789+` (bcrypt `users.thumbprint_hash`) | gate kiosk | Guarded (same tier); no write path here |
| G-09 | GET/POST /api/gate/events | `route.ts:115/127` | `recordGateEvent` `src/lib/gate/events.ts` → per-type tables (`location_exceptions`, `emergency_alerts`, `location_devices`…) | gate operator form UI; streams to gate/stream ring | Guarded (withActiveShift + mutation-guard) |
| G-10 | GET /api/gate/logs | `route.ts:50` | `getAllLogs` → `movement_logs` | operator gate-records page | Guarded; operator fail-closed scoping (route.ts:24-40) |
| G-11 | GET /api/gate/devices | `route.ts:205` | `locations` + `movement_logs` + `users` (operator assignments) | sysadmin gate devices UI | Guarded (admin/sysadmin) |
| G-12 | POST /api/gate/device-push | `route.ts:134` | `device_user_mappings`, `device_verification_settings`, default gate fallback → `recordScan` | biometric ADMS terminals | **Fail-open secret, cross-gate spoof, orphaned mapping table — GATE-02/03** |
| G-13 | GET /api/gate/stream (SSE) | `route.ts:315` | ring buffer `sse-ring-buffer` + Supabase reads of `gates`/`movement_logs` scoped by role | `(operator)/gate` pages, dashboard `LiveGateCounter`, `GlassContext` | Guarded (operator/supervisor/admin/sysadmin/oie); operator fail-closed scoping (route.ts:99-106, 199) |
| G-14 | GET/POST /api/gates (+[id]) | `route.ts:115/122` | `locations` (gates renamed 2028-01) | sysadmin gates page | Guarded (GET wide read; POST admin; DELETE sysadmin) |
| G-15 | GET/POST /api/gates/schedule · current · [id] | `route.ts:79/80` · `current:88` · `[id]:45/47` | `location_schedules`, `location_holidays`, `schedule_exceptions`, `location_access_rules` | sysadmin gate-schedule page, `GateSchedule.tsx` | POST/PUT/DELETE admin/sysadmin; **current GET unguarded tier + service client — GATE-08** |
| G-16 | POST /api/cron/gate-reconcile | `route.ts:24` | `movement_logs` (manual, 15min) → `audit_events`, alerts | scheduled cron | `requireCronAuth` (x-cron-secret) |
| G-17 | POST /api/operator/claim-gate | `route.ts:124` | `users.location_id` claim | operator gate shell | Guarded (operator/supervisor/sysadmin, mutation-guard) |
| G-18 | GET/POST /api/security/shifts (+[id], templates, publish, extra, pending-slots, handover, [id]/accept, [id]/assignments, [id]/close) | publish `route.ts:88` · pending `:26` · templates `:57-64` · handover `:68/71` · accept `:72` · assignments `:62/65` · close `:35` | `security_shift_templates`, `security_shifts`, `shift_post_assignments`, `shift_handover_requests` | `ShiftPublisher.tsx`, supervisor shift pages | All role-gated + route-level `assertCsrf`; global CSRF middleware also covers them. **handover identity gap — GATE-06** |
| G-19 | POST /api/security/ping | `route.ts:58` | `getActiveShift` `src/lib/security/shift.ts`, auto check-in, `guard_live_location`, SSE `publishSecurityEvent` | `GuardOnShift.tsx` | Guarded (operator only); first-ping auto-activates shift |
| G-20 | POST /api/security/presence-ping | `route.ts:155` | `security_presence_requests` | student/staff emergency presence UI | Guarded (mutation-guard, 5/10min) |
| G-21 | /api/security/{live,posts,protocols,stats,locations,notify} | live `:30` · posts `:74-84` · protocols `:40-44` · stats `:49` · locations `:84-94` · notify `:40` | `sos_requests`, `security_posts`, `campus_locations` | supervisor security UI, operator cctv-emergency page | Role-gated (live/stats supervisor+; posts operator read; mutations supervisor+) |
| G-22 | Supervisor gate views: gate-live `:78`, gates/events `:`, headcount `:37`, hardware-health `:22`, devices/replace `:60`, location-map `:`, guards/live `:29`, guard-posts `:`, guard-posts/audit `:19` | files under `src/app/api/supervisor/...` | `locations`, `movement_logs`, `location_devices.last_heartbeat_at`, `security_presence_requests`, `guard_post_audit`, `security_guard_locations` | `GateActivityView.tsx`, `OpsCompliancePanel.tsx`, `LiveGuardsPanel.tsx`, supervisor gate pages | All role-gated (supervisor+; **except GATE-05**) |
| G-23 | Supervisor shift views: shift `:94/98`, shift/live `:73`, shift/handover `:107/108`, shift/history `:68` | files under `src/app/api/supervisor/shift/...` | `security_shifts`, `shift_post_assignments`, `shift_handover_requests` | supervisor shift pages | Role-gated (supervisor/principal/admin/sysadmin) |
| G-24 | Supervisor visitors: overstay `:45`, pre-register `:50/53`, watchlist `:66/73` | files under `src/app/api/supervisor/visitors/...` | `visitor_logs`, watchlist tables | supervisor visitors UI | Role-gated (overstay sup/admin; pre-register incl. faculty/staff) |
| G-25 | Supervisor exceptions `:86`, escalations `:178`, curfew `:81`, coverage-summary `:21`, security-presence/history | files under `src/app/api/supervisor/...` | `student_curfew_scores`, `campus_occupancy`, `guard_post_coverage_logs` | supervisor dashboards | Role-gated **except coverage-summary — GATE-05** |

UI role shells: `(operator)/layout.tsx:24` AuthGuard [operator, worker]; `(supervisor)/supervisor/layout.tsx:20` AuthGuard [supervisor, principal, admin, sysadmin]; `src/app/security/layout.tsx` unguarded but its page mounts AuthGuard client-side. UI guards are advisory; API RBAC above is the authoritative boundary.

---

## 2. Chain traces

### Chain A — Device → decision (every hop present; two defects on the device-push leg)

1. **Gate/device registry:** `location_devices` (created `database/migrations/20270131000003_gate_records_control_plane.sql:171` as `gate_devices`, renamed `20280120000001_rename_gates_to_locations.sql:36`; unique `(location_id,kind)` index `:181` + `serial UNIQUE`). Heartbeat/ownership upsert: `src/lib/gate/events.ts:322-325` (device event writes `last_heartbeat_at`). Health read: `src/app/api/supervisor/gates/hardware-health/route.ts:8-13` (online ≤2m, degraded ≤10m).
2. **Scan event:** operator kiosk → G-01 `recordScan` (`src/server/services/scan/record.ts`); biometric terminal → G-12 device-push → same `recordScan`.
3. **Identity verification:** `record.ts:366-371` `findByUniqueId` + ACTIVE status; device-push maps `device_user_mappings(device_serial,device_user_id)` (route.ts:55-72, **table has no DDL — GATE-03**). Face: G-07 (external FACE_MATCH_URL, fail-closed 503 when unconfigured, NO_STORED_PHOTO 403, audit rows on every denial). Thumb: G-08 (`users.thumbprint_hash` bcrypt compare; registration only via `src/app/api/operator/register-thumbprint/route.ts:88` admin/sysadmin/operator — no biometric write path exists under `/api/gate`).
4. **Pass / leave-chain:** `record.ts:544-552` `validateStudentExitFlow` → `NO_GATE_PASS` 403 for students on OUT without approved pass; pre-checks G-05/G-06; leave chain completeness `verify-leave-chain/route.ts:48-70` (warden+parent+gate-issued).
5. **Decision:** deny = thrown AppError (lockdown `record.ts:400-433`, schedule `record.ts:336-344`, geo `record.ts:356-370`, same-direction `record.ts:440-452`); allow = `process_location_scan` RPC insert (`20280120000001:322`) wrapped in `withSameDirectionGuard` (`same-direction-guard.ts:30+`, occupancy `FOR UPDATE`) at `record.ts:559-575`; pass consumption on OUT `record.ts:650-680` (`permissions` → COMPLETED, `used_at`).
6. **Movement event → live:** same-direction dedup index `idx_movement_logs_dedup` (`20261220000001:23`, minute bucket, non-manual); idempotency + outbox `record.ts:904-940` (`processed_events` ON CONFLICT, `domain_outbox` GATE_PUNCH); autonomous SSE fan-out `record.ts:976-984`.
7. **Live dashboard / headcount / presence:** G-13 stream (role-scoped; unassigned operator → zero rows, route.ts:199), G-10 logs, G-22 headcount (`supervisor/gates/headcount/route.ts:8-25`), presence ledger `record.ts:583-608` (`processPunch`).
8. **Audit / reports:** `auditWrite` at `record.ts:358-365` (geo mismatch), `addAudit` on device replace (`devices/replace/route.ts:53`), cron reconcile G-16, corrections G-03 (integrity broken — GATE-01).

**Chain A verdict:** all hops present; defects concentrated in the unattended device-push leg and in the correction endpoint, not in the core kiosk path.

### Chain B — Guard chain (all hops present; handover identity gap)

1. **Assignment:** `security_shift_templates` (migration `20270131000015_security_shifts.sql`) → templates CRUD G-18 (`templates/route.ts:57-64`); per-shift assignment `shifts/[id]/assignments/route.ts:26-63` (supervisor assigns operator→post, notifies).
2. **Publication:** `publish/route.ts:7-87` — inserts `security_shifts` status `published`, copies-forward assignments from 7 days ago, notifies each copied operator.
3. **Pending slots:** `pending-slots/route.ts:5-24` — posts with `assigned_count < min_guards` across published/active shifts.
4. **Acceptance:** no self-accept endpoint; guard checks in via **first presence ping** `security/ping/route.ts:28-40` (auto flips `assigned→checked_in` + shift `published→active`), or via handover accept below.
5. **Handover:** request `shifts/handover/route.ts:34-66` (inserts `shift_handover_requests`, notifies to-operator) → accept `shifts/handover/[id]/accept/route.ts:28-64` (relieves from-op row, checks in to-op row with `handover_from` = relieved row id — **previous-assignment reference is correct**). **Defect:** `from_operator_id` is taken from the request body without requiring it to be the requestor or the actually-assigned operator → GATE-06.
6. **Presence ping:** `security/ping/route.ts:42-49` writes `guard_live_location` + SSE `publishSecurityEvent("guard_ping")` (`src/lib/security/sse.ts:3-10` → `gate-stream` ring, i.e. delivered through the role-gated G-13 stream). Student/staff variant G-20.
7. **Guard-post audit:** `supervisor/guard-posts/audit/route.ts:8-14` reads `guard_post_audit`; post CRUD `supervisor/guard-posts/route.ts`.
8. **Supervisor monitoring:** `guards/live` (`security_guard_locations` + open `security_presence_requests`, route.ts:8-27), `security/live` (`listOnShift` + active `sos_requests`, route.ts:5-28), `shift/live`, `shift/history`, `coverage-summary` (`guard_post_coverage_logs`, route.ts:10-17).

**Chain B verdict:** wired end-to-end; handover identity validation is the only correctness hole, plus the coverage-summary exposure.

---

## 3. Findings

### P0 / P1 (detailed)

**GATE-01 | P0 | CONFIRMED | Scan-correction endpoint is unguarded and the operator scope check is nullified**
- **Evidence:** `src/app/api/gate/scan/[id]/route.ts:198-205` — `PATCH` exported via `withApiChain(handlePatch, { route, auth: "user", csrf: true, rateLimit: {...} })` with **no `requiredRole`** (default = any authenticated user, per `middleware/authorization.ts:104-106`). Handler passes `original.location_id ?? undefined` as the operator's gate id (`route.ts:170-176`), so in `src/lib/db.ts:864-870` `correctScan` computes `isSameGateOperator = role === "operator" && gateId && origScan.location_id === gateId` — which is **always true** (both sides are the scan's own location), and the block only fires for `role === "operator"` anyway.
- **Expected:** Only gate-scoped operator / supervisor / admin may correct movement records; the scope check should use the caller's claimed gate, not the scan's.
- **Observed:** A student, parent, or worker with any session can POST a correction to *any* `movement_logs` row within the 1-hour window (`db.ts:872-876`), inserting a new `is_correction` log that flips `campus_occupancy` and feeds the dedup index.
- **Impact:** Movement/occupancy/audit chain integrity; a student can erase their own OUT (or flip someone else's scan IN), defeating pass consumption and presence tracking.
- **Recommended correction:** Add `requiredRole: ["operator","supervisor","principal","admin","sysadmin"]` to the PATCH; in `correctScan`, resolve the caller's claimed gate from `users.location_id` (fresh DB read as in `gate/scan/route.ts:50-55`) instead of the passed `location_id`; block corrections for non-owner roles unless supervisor+; keep the 1h window + audit.

**GATE-02 | P1 | CONFIRMED | Biometric device-push: fail-open auth, single shared secret, cross-gate spoof**
- **Evidence:** `src/app/api/gate/device-push/route.ts:23-28` — token check is wrapped in `if (configuredSecret)`; when neither `DEVICE_PUSH_SECRET` nor `INTERNAL_MW_SECRET` is set, **no authentication at all**, and the comparison is non-constant-time (`token !== configuredSecret`). `route.ts:85-97` — `targetGateId = body.location_id || mapped.location_id || active-default-gate`: the client-supplied `location_id` outranks the device's mapped gate, and there is no check that the serial belongs to the target gate. `recordScan` is called with `operatorGateId: targetGateId` (route.ts:106-116) so the operator↔gate match in `record.ts:364` is trivially satisfied, and `supervisedGates` is never passed.
- **Expected:** Secret mandatory (fail-closed); per-device credentials or a serial↔gate binding enforced; push recorded at the device's registered gate only.
- **Impact:** Any host that can reach the endpoint (or any client in the deployment) can inject movement scans for mapped biometric identities at any gate; an unconfigured env silently disables auth.
- **Recommended correction:** Make the secret required (reject 503 when unset, or require `DEVICE_PUSH_SECRET` at boot); constant-time compare; drop `body.location_id` override or validate `serial ↔ location_id` against `location_devices`; key the push rate limit by serial (`route.ts:134` is IP-keyed).

**GATE-03 | P1 | CONFIRMED | `device_user_mappings` has no DDL anywhere in the migration chain or schema.sql**
- **Evidence:** `grep -rn "device_user_mappings" . --include="*.sql"` → zero hits (only `scripts/sync-bridge/mapper.ts:20`, `src/app/api/gate/device-push/route.ts:65`, `src/lib/backup.ts:195` reference it). `database/schema.sql` (consolidated record) has neither the table nor `location_devices`/`gate_devices` (only `locations` at `schema.sql:22`).
- **Expected:** Every table a route reads has a migration creating it.
- **Impact:** The entire biometric push path either 500s on a clean install (missing table) or runs against an undocumented ad-hoc table that schema.sql/backup tooling don't model.
- **Recommended correction:** Add a migration `CREATE TABLE IF NOT EXISTS device_user_mappings(device_serial, device_user_id, user_id, is_active, UNIQUE(device_serial, device_user_id))` + RLS; add `location_devices`, `device_user_mappings` to schema.sql.

**GATE-04 | P1 | CONFIRMED | Device-replace flow is broken by the `(location_id, kind)` unique index and never re-links serial mappings**
- **Evidence:** `supervisor/gates/devices/replace/route.ts:39-51` INSERTs a new `location_devices` row copying `location_id`+`kind` from the old device, then marks the old row `status='retired'` (row retained). `uq_gate_devices_gate_kind` on `(gate_id,kind)` was created in `20270131000003:181-182` and is **never dropped or made partial** in any later migration (verified by grep across `database/migrations/`). So the INSERT violates the unique index → 500 on every replace. Additionally `writeDeviceEvent` (`src/lib/gate/events.ts:322-325`) upserts `ON CONFLICT (location_id,kind)` and would re-touch the *retired* row (reviving it in hardware-health). The route also never re-links `device_user_mappings`/`device_verification_settings` rows from old serial to new serial.
- **Expected:** Replace retires the old device while allowing a same-gate same-kind successor; mappings follow the replacement.
- **Impact:** The only sanctioned way to recover a dead kiosk (UI: `OpsCompliancePanel.tsx:135`) always fails; hardware-health then shows retired devices online.
- **Recommended correction:** Make the unique index partial (`WHERE status <> 'retired'`) in a migration, or delete/replace-conflict on the old row; update `device_user_mappings` + `device_verification_settings` `device_serial` to the new serial in the same transaction; add audit (already present at route.ts:53).

**GATE-05 | P1 | CONFIRMED | `supervisor/coverage-summary` has an empty authz option — any authenticated user can read guard post coverage logs**
- **Evidence:** `src/app/api/supervisor/coverage-summary/route.ts:21` — `export const GET = withAuthorization(handleGet, {})`; `authorization.ts:104-106` shows omitted `requiredRole` (non-admin path) = no role check, i.e. TIER.SELF. The query (route.ts:11-17) returns `guard_post_coverage_logs` (guard shift times per gate) to students/parents included.
- **Expected:** Supervisor-tier read, consistent with sibling routes (`guards/live` route.ts:29, `guard-posts/audit` route.ts:19 both require supervisor/admin/sysadmin).
- **Impact:** Low-sensitivity leak of guard scheduling/coverage to all authenticated roles.
- **Recommended correction:** `requiredRole: ["supervisor","admin","sysadmin"]` (match siblings; add `principal` if policy allows).

**GATE-06 | P1 | CONFIRMED | Handover request/accept accept a body-supplied `from_operator_id` without ownership validation**
- **Evidence:** `security/shifts/handover/route.ts:37-51` — `fromOperatorId = String(b?.from_operator_id ?? auth.userId)` (body wins, no check it's the requestor or the post's assigned operator). `handover/[id]/accept/route.ts:28-45` — accept is legal when `to_operator_id = auth.userId` **or** the acceptor is supervisor/admin/sysadmin; it then relieves `shift_post_assignments` for `from_operator_id` and checks in `to_operator_id` (`route.ts:42-57`), regardless of whether the from-op was actually assigned/checked in at that post.
- **Expected:** Only the assigned from-operator (or privileged supervisor on their behalf, with audit) can originate/accept a handover for a post; accept should verify the from-op holds an active assignment on that post.
- **Impact:** An operator can fabricate a handover from a still-on-post guard, have the incoming guard (or a privileged user) accept, and mark the real guard `relieved`/checked-out → false coverage gaps or silent relief; `handover_from` references the relieved row so the chain looks legitimate.
- **Recommended correction:** For operator acceptors: require `b.from_operator_id == null || b.from_operator_id === auth.userId` on request; on accept, verify a `shift_post_assignments` row exists for `(shift_id, from_operator_id, post_id)` in `assigned/checked_in` before relieving; record actor in audit.

### P2 / P3 (compact)

| ID | Sev | Status | Title | Evidence (file:line) |
|----|-----|--------|-------|----------------------|
| GATE-07 | P2 | CONFIRMED | Replay window for device pushes is only the same-direction 1-minute dedup index; `processed_events` key is `manual:<server-now>:<person>` (fresh server timestamp per retry), so a replayed push after 60s creates a second movement record | `record.ts:904-906,913-919`; `idx_movement_logs_dedup` in `20261220000001:23`; device-push passes no `deviceId` (`device-push/route.ts:106-116`) |
| GATE-08 | P2 | CONFIRMED | `gates/schedule/current` GET has no `requiredRole` (any authed user, incl. students) and reads via `getSupabaseServiceClient()` (RLS-bypassing), inconsistent with `gate/devices` which dropped the service client in "audit finding G-03" | `gates/schedule/current/route.ts:88` (`withAuthorization(handleGet)`), `:9,16`; contrast `gate/devices/route.ts:8-11` comment |
| GATE-09 | P2 | CONFIRMED | `GET /api/gate/scan/[id]` exposes one arbitrary movement record incl. person name/roll/department to `parent`/`guardian`/`faculty` roles (UUID-gated, low enumerability) | `gate/scan/[id]/route.ts:188-196` |
| GATE-10 | P3 | CONFIRMED | Handover accept when from-op never checked in: relieve UPDATE matches nothing (`prevAssign` empty) yet the new `checked_in` row is still inserted with `handover_from = null` | `shifts/handover/[id]/accept/route.ts:42-57` |
| GATE-11 | P3 | CONFIRMED | device-push operator identity falls back to a synthetic non-existent user UUID `00000000-…-000000000001`, so `movement_logs.operator_id` points at a ghost row | `device-push/route.ts:100-104` |
| GATE-12 | P3 | CONFIRMED | `supervisor/gate-live` scoping is fail-open when a supervisor has zero `supervised_locations` (empty array → campus-wide query) | `supervisor/gate-live/route.ts:30-35` (filter `cardinality($1)=0 → no filter`); contrast `gate/stream` fail-closed at `route.ts:199` |
| GATE-13 | P3 | CONFIRMED | `location_devices` + `device_user_mappings` + `guard_post_coverage_logs` absent from `database/schema.sql` (consolidated schema of record) | `grep` over `database/schema.sql` |
| GATE-14 | P3 | NOTE | Token compare in device-push not constant-time; global CSRF is enforced by edge middleware for all mutating routes (`middleware.ts:286-297`), so bare-`withAuthorization` shift routes are CSRF-safe despite lacking route-level guards | `device-push/route.ts:27`; `middleware.ts:286` |

Positive evidence (no finding): kiosk scan path is fully guarded (`gate/scan/route.ts:31-133`: TIER.OPERATOR + fresh DB gate + per-operator 300/min + CSRF); face matching is fail-closed and audited on every denial (`verify-face/route.ts:52-108`); thumbprint storage is bcrypt-hashed with no write path under `/api/gate` (registration: `operator/register-thumbprint/route.ts:88`); SSE stream open is role-gated with heartbeat (15s ping), 45s auto-close, abort cleanup, per-replica capacity cap, and operator fail-closed scoping (`gate/stream/route.ts:86-317`); cron reconcile is secret-gated (`cron/gate-reconcile/route.ts:17,24`).

---

## 4. Theoretical test cases

| TC | Scenario | Actor/role | Preconditions | Expected API behavior | Expected DB change | Downstream effect | Static evidence | Runtime req |
|----|----------|-----------|---------------|----------------------|--------------------|-------------------|-----------------|-------------|
| TC-GATE-01 | Kiosk OUT scan, student has valid approved pass | operator (bound gate) | `permissions` row APPROVED, window open, student IN | 200; `consumedPassId` set | `movement_logs` row; occupancy→OUT; pass→COMPLETED/used_at | SSE GATE_PUNCH; returns timeline shows used | `record.ts:650-680`, `gate/scan/route.ts:112-120` | runtime |
| TC-GATE-02 | OUT scan, student has no pass | operator | no `permissions` row | 403 NO_GATE_PASS | none | gate UI shows deny | `record.ts:544-552` | runtime |
| TC-GATE-03 | Same-direction re-scan within a minute | operator | last log OUT for person | 409 CONFLICT (dedup index + occupancy lock) | none | UI prompts correction | `record.ts:440-452`, `same-direction-guard.ts:30`, `20261220000001:23` | runtime |
| TC-GATE-04 | Replayed identical device-push after 2 min | unauthenticated device (secret set) | prior push accepted | 200 again (GATE-07): new `movement_logs` row with different id | duplicate movement record | headcount double-count; occupancy flip-flop | `record.ts:904-906`; `device-push/route.ts:106-116` | runtime |
| TC-GATE-05 | device-push while `DEVICE_PUSH_SECRET` unset | any host | env unset | 200 for a valid mapping (fail-open) — should be rejected | scan recorded unauthenticated | unauthenticated movement injection | `device-push/route.ts:23-28` | runtime |
| TC-GATE-06 | device-push with `location_id` of another gate | device at gate A | mapping exists | scan recorded at gate B (spoof) | `movement_logs.location_id = B` | gate B headcount inflated | `device-push/route.ts:85-97` | runtime |
| TC-GATE-07 | device-push on clean DB | device | `device_user_mappings` absent | 500 (SQL error) | none | push path dead | GATE-03 grep evidence | runtime |
| TC-GATE-08 | Supervisor replaces dead kiosk | supervisor | old device active | 500 unique violation (GATE-04) | new row not created; old row not retired | hardware-health shows retired device online | `replace/route.ts:39-51`; `20270131000003:181` | runtime |
| TC-GATE-09 | Student PATCHes any scan <1h old | student | any recent `movement_logs` id | 201 correction accepted (GATE-01) | new `is_correction` log; occupancy flip | audit chain corrupted | `gate/scan/[id]/route.ts:198-205`; `db.ts:864-870` | runtime |
| TC-GATE-10 | Operator PATCHes scan at *another* gate | operator @gate A | scan at gate B | blocked (scope check) — but check is nullified only when route passes `location_id`; as written it still passes | none if fixed | — | `db.ts:866-870` | runtime |
| TC-GATE-11 | Guard first ping on a published shift | operator (assigned) | assignment `assigned`, shift `published` | 200; auto check-in | `shift_post_assignments`→checked_in; shift→active; `guard_live_location` row | guard ping visible on SSE `gate-stream` | `security/ping/route.ts:28-49` | runtime |
| TC-GATE-12 | Guard ping with no active shift | operator | no assignment | 403 NO_ACTIVE_SHIFT | none | — | `ping/route.ts:24-26` | runtime |
| TC-GATE-13 | Outgoing guard requests handover, incoming accepts | operator from/to, same post | both assigned | request 201; accept 200 | from-op `relieved`, to-op `checked_in` w/ `handover_from` | post coverage continuous | `shifts/handover/route.ts:34-66`, `[id]/accept/route.ts:28-64` | runtime |
| TC-GATE-14 | Operator fabricates handover from a third party | operator X | guard Y on post | request accepted (GATE-06); Y can be marked relieved by accept | false `relieved` row | coverage gap hidden | `handover/route.ts:37-51` | runtime |
| TC-GATE-15 | Student reads coverage-summary | student | authenticated | 200 with guard post coverage logs (GATE-05) — should 403 | none | leak | `coverage-summary/route.ts:21` | runtime |
| TC-GATE-16 | Student reads `gates/schedule/current` | student | authenticated | 200 rules+holidays via service client (GATE-08) | none | schedule policy visible | `schedule/current/route.ts:88` | runtime |
| TC-GATE-17 | Supervisor publishes a shift from template | supervisor | template active | 201; copies-forward 7-day assignments; notifications | `security_shifts` published + assignment rows | pending-slots list updated | `publish/route.ts:30-80` | runtime |
| TC-GATE-18 | Face verify with matcher unconfigured | operator | `FACE_MATCH_URL` empty | 503 FACE_MATCH_NOT_CONFIGURED + audit row | `audit_events` | fail-closed gate | `verify-face/route.ts:52-66` | runtime |
| TC-GATE-19 | Stream open by unassigned operator | operator, no `users.location_id` | — | SSE connects, streams zero gate rows (fail-closed) | none | no cross-gate leak | `gate/stream/route.ts:99-106,199-203` | runtime |
| TC-GATE-20 | Cron reconcile sweeps unmatched manual scans | cron secret | manual log <15min, unresolved | 200; resolution + alert written | `audit_events` (agent), alert row | operator one-click confirm queue | `cron/gate-reconcile/route.ts:24-60` | runtime |

---

## 5. RUNTIME_REQUIRED backlog

1. Verify `public.device_user_mappings` exists in the live DB (GATE-03) and backfill its DDL into a migration.
2. Execute a device replace against a staging DB to confirm the `uq_gate_devices_gate_kind` violation (GATE-04), then apply the partial-index migration.
3. Confirm `DEVICE_PUSH_SECRET`/`INTERNAL_MW_SECRET` are set in every deployment; add a boot-time assertion (GATE-02).
4. Run TC-GATE-04/09 as regression tests once the fixes land (replay dedup + correction RBAC).
5. Confirm `process_location_scan` RPC behavior for `is_manual=true` corrections (index excludes manual rows — verify correction flow still dedups).
6. Confirm `student_curfew_scores` writer (curfew endpoint reads only; no writer found in this package — locate it, likely a scheduled job outside WP-GATE scope).
7. Mock-only vitest: not executed (gate flows require Postgres + RPCs; a server-free unit test of `correctScan` scoping would be safe and is recommended as a follow-up).

## 6. NOT_INSPECTED (within package) + why

- **`proxyRustGateStream` internals** (`gate/stream/route.ts:87` delegates when a Rust sidecar is configured) — native binding; static read of the JS fallback only.
- **`src/lib/gate/blueprints.ts` field schema engine** and the 10 automation rules behind `recordGateEvent` — large; only the entry point and dispatchers in `lib/gate/events.ts` were inspected.
- **Escalations/exceptions service internals** (`supervisor/escalations/route.ts` is 178 lines of read logic; only the guard surface was checked).
- **`visitor-passes/*` photo/scan sub-APIs** — adjacent to face verify but outside gate core; only noted the photo endpoints exist for future biometric-storage audit.
- **S5 power-schedule UI** (`(sysadmin)/sysadmin/s5-power-schedule`) — not part of gate/security decision paths.
- **UI pixel-level consumers** beyond endpoint grep — component props/state not reviewed.

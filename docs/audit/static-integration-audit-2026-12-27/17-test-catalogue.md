# 17 — Theoretical E2E Test Catalogue (consolidated)

Consolidated from the §test-case sections of the 6 completed work packages. INTG test cases appended at integration. **All cases are theoretical (source-derived); none have been executed — execution is the runtime phase.** Status: every row carries a runtime-verification requirement; see 19-runtime-backlog.md for the shared backlog.



## WP-ATTEND — attendance & marks (source: wp-attendance.md)
## 4. Theoretical test cases

| TC | Scenario | Actor/role | Preconditions | Expected API | Expected DB | Downstream effect | Static evidence | Runtime-verification requirement |
|---|---|---|---|---|---|---|---|---|
| TC-ATT-01 | take attendance for unassigned class | faculty | no assignment row | 403 FORBIDDEN | no write | none | take/route.ts:45-61 | verify FK data + guard live |
| TC-ATT-02 | re-take same class+day | faculty | 1 row exists | 200, upsert | 1 row, status overwritten, updated_at bump | dedupe holds | take/route.ts:92-100 | confirm no dup row |
| TC-ATT-03 | threshold after lowercase 'present' marks | student | faculty-take marks exist | 200 verdict with pct>0 | none | eligibility correct | FAILS by design — verdict exact 'PRESENT' (attendance-verdict.ts:69) | reproduce ATT-01 |
| TC-ATT-04 | amend locked register | sealing faculty | LOCKED row | 200 + newPct reflecting credit | amendment row + N 'PRESENT' credit rows + outbox | hall-ticket unlock correct | amend/route.ts:72-148; newPct wrong (ATT-02) | verify outbox + ticket engine consume |
| TC-ATT-05 | take inside a LOCKED window | faculty | lock row LOCKED covering today | 409/403 (lock respected) | no write | register sealed | NO such check exists (ATT-04) | reproduce unguarded write |
| TC-ATT-06 | dispute duplicate same day | student | OPEN dispute exists | 400 DUPLICATE | no 2nd row | queue stays 1 | UNIQUE(person_id,date,status); dispute/route.ts:42-49 | confirm ON CONFLICT DO NOTHING path |
| TC-ATT-07 | HOD approves "was present" dispute | hod | OPEN dispute + absent row | 200 RESOLVED | disputes row flips; attendance_records row flipped to present + daily recomputed | report/aggregates show present | only disputes row flips (ATT-05) | verify report after resolve |
| TC-ATT-08 | staff missed-scan submit | staff | missing punch | 201 submitted | correction row visible to supervisor | punch history intact | route unsatisfiable vs DDL (ATT-03) | observe actual error code |
| TC-ATT-09 | double check-in | staff | IN open today | 409 ALREADY_CHECKED_IN | no row | no dup | check-in/route.ts:59-76 | confirm guard on live data |
| TC-ATT-10 | unpaired IN at day end | staff | IN only | intervals show open interval, present counted, out null | none (derived) | presence correct | lib/attendance-intervals.ts:10-25,317 | run with fixture rows |
| TC-ATT-11 | bulk-import dup keys in batch | admin | 2 rows same student+date | 200 with per-row report | atomic apply | none | statement aborts on 2nd key (ATT-09) | confirm 500 vs partial |
| TC-ATT-12 | bulk-import unknown studentId | admin | invalid UUID | 200 with failed-row list | nothing written | none | `::uuid` cast aborts (ATT-09) | confirm batch abort |
| TC-ATT-13 | faculty reads foreign class roster | faculty | no assignment | 403/empty | none | none | returns full roster + global disputes (ATT-06) | confirm leak live |
| TC-ATT-14 | student reads weekly-attendance | student | any | self-only list | none | none | returns up to 200 peers (ATT-06) | confirm leak live |
| TC-ATT-15 | close live session with unconfirmed students | faculty | unconfirmed remain | 409 ROSTER_NOT_VERIFIED | no persist | none | session/route.ts:230-237 | confirm UI re-verify loop |
| TC-ATT-16 | take attendance 02:00 IST | faculty | UTC day differs from IST day | single row for today-IST | 1 row, key consistent with date | no dup | UTC slice vs CURRENT_DATE (ATT-11) | run at window |
| TC-ATT-17 | student confirms on other replica | student | session opened on replica A | 200 | — | — | in-memory store (session-store.ts) | multi-replica runtime only |
| TC-ATT-18 | condonation APPROVED + fee cleared | principal/admin | PENDING_CAC row | 200 state flips | attendance_condonations updated + audit | hall ticket unlocks | condonation/[id]/route.ts:54-88 | verify ticket engine consumer |
| TC-ATT-19 | HOD open sessions report | hod | condonation rows exist | 200 with open_disputes | none | HOD desk usable | subquery 500s (ATT-08) | confirm live error |
| TC-ATT-20 | worker deletes own pings | worker | pings exist | 200 cleared | own ping rows deleted, lat/lng nulled | self-erased log | workers/attendance/route.ts:81-87 | confirm self-scope only |


## WP-GATE — gate/security shifts/devices (source: wp-gate-security.md)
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


## WP-SCHED — scheduling & time (source: wp-scheduling-time.md)
## 5. Theoretical test cases

| TC | scenario | preconditions | expected behavior | static evidence | runtime requirement |
|----|----------|---------------|-------------------|-----------------|---------------------|
| TC-SCHED-01 | Overnight gate window 22:00–06:00, scan at 02:00 IST | active `location_schedules` row, gate open | scan allowed (inside window) | gate-schedule.ts:79-83 string compare → reports CLOSED (bug SCHED-07) | RUNTIME: confirm with seeded schedule + mocked clock |
| TC-SCHED-02 | Overnight guard shift 22:00→06:00 published via template | template `start_time=22:00:00, end_time=06:00:00` | `starts_at=D@22:00+05:30`, `ends_at=(D+1)@06:00+05:30` | publish/route.ts:37-43 (text compare, `+05:30` literal) | RUNTIME: publish and inspect row |
| TC-SCHED-03 | 24h template 00:00→00:00 | template equal start/end | unambiguous: reject or treat as 24h with explicit rule | `end_time <= start_time` true → overnight (SCHED-04) | static-only; decide policy then test |
| TC-SCHED-04 | Extra shift overlapping published shift, same post | published shift D 08:00–16:00 post P | 409/flag on overlap, or explicit overlap warning | extra/route.ts has zero overlap check (SCHED-04) | RUNTIME: insert, expect guard-absent today |
| TC-SCHED-05 | Same operator assigned to two shifts on consecutive dates with overlapping windows (22:00–06:00 + next-day 02:00–10:00) | two shifts, one operator | reject or flag double-booking | `UNIQUE(shift_id, operator_id)` only (000015:42) — allowed today | RUNTIME: expect no guard |
| TC-SCHED-06 | Handover accepted 2h after shift end | shift closed 06:00, accept at 08:00 | reject (outside window) or require supervisor | accept route has no time check (SCHED-12) | RUNTIME |
| TC-SCHED-07 | Concurrent accepts of one pending handover | one pending row | exactly one succeeds (`WHERE status='pending'` guard) | accept route UPDATE...WHERE status='pending' ✓ | RUNTIME: two parallel POSTs |
| TC-SCHED-08 | Pass valid 18:00–23:59 D; OUT scan at 00:30 D+1 with pass unconsumed | approved pass, no used_at | scan must NOT consume (window closed) | record.ts:626-650 has no window filter (SCHED-08) → consumes today | RUNTIME: boundary case |
| TC-SCHED-09 | Pass window starts tomorrow; OUT scan today | from_date = D+1 09:00 | no consumption / PASS_NOT_YET_VALID at verify | verify-pass POST blocks at `PASS_NOT_YET_VALID` ✓; scan path still consumes (SCHED-08) | RUNTIME |
| TC-SCHED-10 | QR token exp at boundary: `exp` == now (app clock) | token signed, exp within 1s | deterministic verdict regardless of process drift | `claim.exp*1000 < Date.now()` app clock (SCHED-08) | RUNTIME: mock clocks |
| TC-SCHED-11 | Attendance take at 01:00 IST (19:30 UTC D-1), re-take same day | one prior take yesterday | update today's row only, yesterday untouched | take/route.ts:75 UTC `dateKey` collides with yesterday's dedupe (SCHED-06) | RUNTIME: seed + boundary call |
| TC-SCHED-12 | Register-open cron during a 10:00–10:50 period, host UTC | period row TIME 10:00 | prompt at ~10:00 IST | register-open:24-46 local clock → fires ~10:00 UTC instead (SCHED-05) | RUNTIME |
| TC-SCHED-13 | `nextClassSession` when now=09:30 IST and period ends 06:00 IST | class_periods rows | period NOT upcoming (ended) | class-session.ts:118-120 string compare says "upcoming" (SCHED-10) | static proof + RUNTIME confirm |
| TC-SCHED-14 | `nextDateForWeekday` on Sunday 03:00 IST (= Sat 21:30 UTC) | faculty has Saturday sessions | next Saturday date = today IST | context-resolver:190-195 `getUTCDay()` → Friday (SCHED-03/V3) | static + RUNTIME |
| TC-SCHED-15 | Two sections assigned to Room A, same day+period | linter input | publish blocked with `room_clash` | linter:261-275 ✓ | RUNTIME: publish path |
| TC-SCHED-16 | Two subjects of same roll, same exam_date, different halls, 09:00–11:00 both | CSV import | flagged or rejected | no overlap check (SCHED-11) | RUNTIME: import CSV |
| TC-SCHED-17 | Curfew watch for 22:00 curfew created on GATE_OUT | facilities curfew_time=22:00 | due_at = D@22:00 IST | hostel/passes/action:167 builds UTC instant (SCHED-09) → due 03:30 D+1 | RUNTIME: inspect row |
| TC-SCHED-18 | deadline-ticker tick against live schema | one OPEN due watch | flips BREACHED, outbox event correct type | SELECT references missing `tenant_id/assigned_role` (SCHED-02) → errors; plus watch_type enum mismatch | RUNTIME (will fail) |

---


## WP-PASS — passes/QR/guardian (source: wp-passes-qr-guardian.md)
## 4. Theoretical test cases

| TC | Scenario | Actor/role | Preconditions | Expected API behavior | Expected DB change | Downstream effect | Static evidence | Runtime |
|---|---|---|---|---|---|---|---|---|
| TC-PASS-01 | Student creates gate pass for own roll | student | user active, unique_id set | 200, pass PENDING | location_passes + permissions mirror rows | Approver queue shows ticket | passes/route.ts:216-361 | no |
| TC-PASS-02 | Student creates pass for another's roll | student | roll ≠ own unique_id | 403 FORBIDDEN | none | none | route.ts:257-270 | no |
| TC-PASS-03 | Parent creates pass for non-linked child | parent | child roll ∉ getParentChildren | 403 | none | none | route.ts:271-280 | no |
| TC-PASS-04 | Principal approves in-scope pass | principal (block X) | student in block X | 200; final_status APPROVED | location_passes + permissions flip | ticket QR issuable | [passId]/route.ts:89-156 | no |
| TC-PASS-05 | Caretaker approves pass for other block | caretaker | scope excludes student | 403 FORBIDDEN_HOSTEL_SCOPE | none | no SoD bypass | [passId]/action/route.ts:74-91 | no |
| TC-PASS-06 | Issue QR for APPROVED unused ticket | student owner | ticket APPROVED, unused, in window | 200 token, exp 900s | none | gate verify returns valid | permissions/[ticket]/qr/route.ts:59-82 | no |
| TC-PASS-07 | Gate scans rotating JWT twice (replay) | operator | token jti T1 scanned | 1st 200; 2nd 401 replayed | scan_nonces row for T1 | 2nd gate attempt blocked | qr-token.ts:70-78 | no |
| TC-PASS-08 | 2-seg pass token replay within window | operator | valid 2-seg token | both calls 200 (no nonce check) | none | unbounded "valid" reads; actual entry still gated by used_at at scan | gate/verify-pass/route.ts:204-277 | no |
| TC-PASS-09 | Any authenticated user drains another's nonce | visitor | target's fresh rotating token | POST verify-pass 200 (attacker), target's own scan 401 | attacker's insert consumes jti | DoS of target's gate access | verify-pass POST no role (289); qr-token.ts:72 | no |
| TC-PASS-10 | OUT scan with home_out + approved modern pass | operator | permissions APPROVED window | 200; pass consumed | permissions.used_at set | subsequent scans NO_GATE_PASS | record.ts:630-660 | no |
| TC-PASS-11 | OUT scan with only legacy location_passes approved | operator | legacy row final_status APPROVED | scan allowed; legacy row NOT marked used | location_passes unchanged | unlimited re-entries while window open | student-exit-flow.ts:182-215; record.ts (no legacy update) | no |
| TC-PASS-12 | Student leave DRAFT → warden → parent → gate chain | student/warden/parent/operator | linked via student_details.guardian_id | DRAFT→WARDEN_APPROVED→PARENT_ACKNOWLEDGED→(cron) GATE_ISSUED; verify-leave-chain valid:true only when all 3 stamps set | leave_requests stamps | gate accepts chain | warden/leaves:143-153; parent/leave/acknowledge:53-60; cron:119-138; verify:30-74 | no |
| TC-PASS-13 | Same chain with OTP-linked guardian only | guardian (verified via OTP) | guardian_links verified, no student_details row | acknowledge 403 (not a ward) | none | chain stuck at WARDEN_APPROVED | acknowledge:17-47 vs verify:45-54 | no |
| TC-PASS-14 | Expired leave still validates at gate | operator | GATE_ISSUED, to_ts 3h ago, expires_at NULL | verify-leave-chain valid:true (window unchecked) | none | overstay accepted | verify-leave-chain:30-74 | no |
| TC-PASS-15 | Student issues leave; 30-min cron ticks | student + cron | DRAFT, created 2h/6h ago | low/medium alert rows | alerts inserts; EXPIRED never set | reminders only | cron/leave-chain:60-138 | no |
| TC-PASS-16 | Parent requests child-activity | parent | linked via student_details | 500 (unknown columns) | none | feature dead | child-activity:68-71 vs DDL 20261022:271 | no (column error deterministic) |
| TC-PASS-17 | Visitor day-pass issue + scan at own gate | operator (gate G) | pool row exists | 201 pass; scan IN/OUT 200, movement_log w/ visitor_pass_id | visitor_passes row + pool counter; movement_logs insert | use-cap + completion | visitor-pass.ts:122-277, 400-526 — **but see F-P1-01 column mismatch** | YES (schema-dependent) |
| TC-PASS-18 | Operator scans pass at foreign gate | operator (gate A) | pass issued at gate B | 403 VISITOR_PASS_WRONG_GATE | none | none | visitor-pass.ts:358-374 | no |
| TC-PASS-19 | Any authenticated user validates visitor token + reads phone | student | active VPASS token | 200 with visitorPhone+token | none | PII exposure | visitor-passes/validate:39-98 (no role) | no |
| TC-PASS-20 | Batch-verify codes at peak | operator | public.passes row created by admin | 500 (unknown columns p.code/p.expires_at) | none | batch verify dead | batch-verify:24-27 vs schema.sql:1485 | no |


## WP-AUTHZ — roles & security (source: wp-roles-security.md)
## 5. Theoretical test cases

| TC | Scenario | Actor + required permission | Preconditions | Expected API behavior | Expected DB change | Security implication | Static evidence | Runtime |
|---|---|---|---|---|---|---|---|---|
| TC-AUTHZ-01 | Delegatee passes admin gate | student w/ active campus delegation of `admin` | admin granted row via delegate endpoint | `/api/admin/*` gate 200 (delegationId in audit) | n/a (gate only) | AUTHZ-01 escalation | authorization.ts:176-182 | RUNTIME |
| TC-AUTHZ-02 | `can_mutate=false` blocked on POST | delegatee, row `can_mutate=false` | after AUTHZ-05 fix | 403 on POST/PATCH/DELETE through fallback; GET allowed | n/a | AUTHZ-05 | entityAuthorization.ts:59-69 | RUNTIME |
| TC-AUTHZ-03 | Revocation honored | delegatee, `revoked_at` set | new revoke endpoint | 403 on all fallback gates | `delegations.revoked_at` | AUTHZ-09 | — (missing) | RUNTIME |
| TC-AUTHZ-04 | Expired delegation | delegatee past `expires_at` | TTL window lapsed | 403; incident event emitted | n/a | window semantics | entityAuthorization.ts:64; authorization.ts:186-244 | RUNTIME |
| TC-AUTHZ-05 | Guardian B reads guardian A's child movements | guardian B | link A exists | **403 (after fix)**; currently 200 + rows | n/a | AUTHZ-02 IDOR | students/[id]/movements:49-58 | RUNTIME |
| TC-AUTHZ-06 | Guardian ack not their ward | guardian, foreign leaveRequestId | ward set disjoint | 403 "does not belong to your ward" | no status change | ward scoping | parent/leave/acknowledge:34-47 | RUNTIME |
| TC-AUTHZ-07 | Guardian verifies foreign link w/ stale OTP | guardian, link >15min old | OTP hash still set | **422/404 after fix**; currently 200 | `verification_status` flip | AUTHZ-07 | guardian/verify:40-43 | RUNTIME |
| TC-AUTHZ-08 | Unknown domain publish | principal, `domain="routing_policies"` (known) and `domain="users"` (unknown) | rows exist | known: UPDATE; unknown: **400 after fix**; currently silent swallow | `routing_policies.status` flip; none | AUTHZ-03 injection | publish-or-rollback:51,134,147 | RUNTIME |
| TC-AUTHZ-09 | Publish w/o fresh step-up | principal, cookie-only (no step-up <5min) | — | 401 STEP_UP_REQUIRED after fix; currently 200 | n/a | AUTHZ-03 | :72 vs step-up.ts:31-45 | RUNTIME |
| TC-AUTHZ-10 | MCP cross-role tool | student user + registered active client | one `external_mcp_clients` row | **403 role_not_in_tool_family after fix**; currently allowed → dashboard data | audit `mcp.request.*` row | AUTHZ-04 | request-authorization.ts:167-181 | RUNTIME |
| TC-AUTHZ-11 | MCP unregistered prefix | any client, tool `principal.get_dashboard` before fix | — | denied (`unregistered_tool`/family) | denial audit | AUTHZ-04 | :162-172 | RUNTIME |
| TC-AUTHZ-12 | Lockdown lift VP w/o delegation | vice_principal, no delegation row | ACTIVE rule exists | 403 "No active delegation" | no lift | SoD/VP exclusion | admin/lockdown:226-246 | RUNTIME |
| TC-AUTHZ-13 | Lockdown lift delegated VP | VP + active `vice_principal` delegation | row in delegations | 200 lift w/ audit `role=vice_principal` | `lockdown_rules.status=LIFTED` | delegation lift | :230-233 + workflow.ts:54-69 | RUNTIME |
| TC-AUTHZ-14 | Two-person lockdown co-sign | supervisor campus-wide create | — | status PENDING_PRINCIPAL; only principal PATCH approves (403 for others) | `approved_by` set on PATCH | quorum | admin/lockdown:127-136,178-186 | RUNTIME |
| TC-AUTHZ-15 | Worker self-close ticket | worker, `proof_approval` | latest ticket is worker's own | **403 after fix**; currently CLOSED | `work_orders.status` | AUTHZ-06 SoD | ops/harness:237-249 | RUNTIME |
| TC-AUTHZ-16 | Ops-harness per-mutation gate | caretaker fires `dispatch_urgent_task` | — | 403 FORBIDDEN + `OPS_HARNESS_DENIED` audit | n/a | gate interaction | ops/harness:55-73 | RUNTIME |
| TC-AUTHZ-17 | Delegatee on ops harness | student w/ campus `worker` delegation | — | route gate passes, per-mutation 403 (native role) | n/a | fallback neutralized | :272-278 + :61 | RUNTIME |
| TC-AUTHZ-18 | HOD empty dept fail-closed | hod, `department_id IS NULL` resolves correction in dept | — | 0 rows → 404 | no update | boundary | hod/corrections/[id]/resolve:28-41 | RUNTIME |
| TC-AUTHZ-19 | Access-request self-decide | principal who requested, `decide` | pending row | allowed today (no maker≠checker); **403 after fix** | `decided_by=caller` | AUTHZ-13 | access-requests/[id]/decide:17-30 | RUNTIME |
| TC-AUTHZ-20 | Cron endpoint w/o secret | any caller | `CRON_SECRET` unset | 500 fail-closed | none | cron-auth | cron-auth.ts:17-19 | RUNTIME |


## WP-UI — frontend wiring (source: wp-frontend-wiring.md)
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


20 (ATTEND) + 20 (GATE) + 18 (SCHED) + 20 (PASS) + 20 (AUTHZ) + 19 (UI) + 18 (INTG) = **135 test cases**, all source-derived, none executed.

## WP-INTG — cross-module/DB/jobs (source: wp-crossmodule-db-jobs.md, 18 cases)
## 5. Theoretical test cases

| TC | Scenario | Actors | Preconditions | Expected cross-module behavior | Static evidence | Runtime req |
|----|----------|--------|---------------|-------------------------------|-----------------|-------------|
| TC-INTG-01 | Class-scope announce | admin | 2 students+faculty in class | 3 notifications rows (recipient_type 'user') persisted; delivered=inserted | bus.ts:104 vs schema.sql:243 CHECK | RUNTIME |
| TC-INTG-02 | Morning gate-in | student | active face-time policy | LATE_CHECKIN watch seeded on GATE_IN; OPEN after cutoff→BREACHED | orchestrator.js:328 cols vs 0056 DDL; silence-ticker.ts:20 catch | RUNTIME |
| TC-INTG-03 | Silence sweep | system | due LATE_CHECKIN OPEN | Sweep marks BREACHED, emits DEADLINE_BREACHED outbox | silence-ticker.ts:16-20 | RUNTIME |
| TC-INTG-04 | Guardian notify | admin | addNotification('guardian', id, …) | Row persisted | db.ts:2157 vs schema.sql:243 | RUNTIME |
| TC-INTG-05 | Outbox poison event | worker | event fails 5× | Row DEAD_LETTER + ops alert row persisted | outbox_relay.js:226-232 recipient_id NOT NULL | RUNTIME |
| TC-INTG-06 | Supervisor dashboard on migrated DB | supervisor | rename migration applied | occupancy matrix 200 with locations data | 11 `.from('gates')` refs | RUNTIME |
| TC-INTG-07 | Gate pass check on fresh bootstrap | operator | schema.sql+migrations replay only, no studio tables | verify-pass 200/404-semantic (not SQL error) | INTG-04 | RUNTIME |
| TC-INTG-08 | Replayed scan webhook | kiosk | same idempotencyKey twice | Second call isDuplicate=true, one movement_logs row | record.ts:915 ON CONFLICT | RUNTIME |
| TC-INTG-09 | Shift publish, no 7-day history | supervisor | template active, yesterday empty | New operator notified + supervisor notified | publish/route.ts:58-81 | — |
| TC-INTG-10 | Auto-close crash mid-job | system | shift ends, worker killed between UPDATEs | Shift closed AND assignments no_show atomically | shift_auto_close.js:6-18 (no tx) | RUNTIME |
| TC-INTG-11 | Duplicate attendance take | faculty | same (person,date,class) twice | Single attendance_records row (dedupe_key upsert) | take/route.ts:93-95 | RUNTIME |
| TC-INTG-12 | Partial-overlap leave at gate | operator | leave 09:00-15:00, query 08:00-16:00 | valid=false → override path (by design? confirm) | verify-leave-chain:44-47 | — |
| TC-INTG-13 | Attendance-below-min exam gate | system | 74% < 75% min | Student excluded from signed manifest | cron/exam-eligibility-manifest:62-83 | RUNTIME |
| TC-INTG-14 | Visitor pass gate entry | visitor+guard | approved visitor_passes | visitor_logs + movement_logs + dedupe | E19/E20 | RUNTIME |
| TC-INTG-15 | Cron queue drain, Twilio down | cron | provider 500 | Row → 'failed' with reason, retry next tick | cron/dispatch-notifications:30-80 | RUNTIME |
| TC-INTG-16 | Fresh-replay outbox shape | dba | migrations replayed in version order | Live table = 0056 shape; TS relay tick throws | INTG-06/11 | RUNTIME |
| TC-INTG-17 | Family CSV on fresh bootstrap | parent | no guardian_relations | 500 (missing table) vs 200 | INTG-09 | RUNTIME |
| TC-INTG-18 | Mark-read dedup | student | legacy `read` column rows | Inbox filtered by read_at IS NULL only | 20261030000001 | RUNTIME |


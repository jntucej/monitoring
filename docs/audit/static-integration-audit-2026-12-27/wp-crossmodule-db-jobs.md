# WP-INTG — Cross-Module/DB/Jobs Static Integration Findings

- Date: 2026-12-27
- HEAD: `b6cf6fc74 feat: add protected admin page for external MCP management + API endpoints` (recorded at start; parallel session may have moved it — working tree audited as-is)
- Auditor: WP-INTG subagent (retry)
- Status: COMPLETE
- Mode: STRICT static — no services started, no mutations; reads/grep/read-only git only. No test runs (RUNTIME_REQUIRED where noted).

## 1. Integration edge register

Legend: V = VERIFIED_STATIC, PV = PARTIALLY_VERIFIED, B = BROKEN. Evidence cites producer→consumer.

| ID | Edge | Producer (file:line) | Consumer (file:line) | Contract | Trigger | Authz | Failure/Idempotency | Status |
|----|------|----------------------|----------------------|----------|---------|-------|---------------------|--------|
| E1 | Student↔attendance | `src/app/api/student/attendance/dispute/route.ts` writes attendance_disputes | `src/app/api/faculty/attendance/roster/route.ts` + `hod/attendance/corrections/[id]/resolve/route.ts:37` | `attendance_disputes` (DDL 20270116000002); `attendance_records` (schema.sql:1260, dedupe_key idx) | Student dispute | student role | ON CONFLICT(dedupe_key) DO UPDATE on take (`faculty/attendance/take/route.ts:93`) | V |
| E2 | Student↔timetable | `src/app/api/student/timetable/route.ts:149-190` | `src/app/(student)/student/timetable/page.tsx:52` | class_periods + course_enrollments (DDL 20271207000002) + faculty_assignments + student_details.class_id | Page load | student | — | V |
| E3 | Student↔guardian | student_details.guardian_id (schema.sql idx:1150); `guardian_relations` queried `passes/[passId]/status/route.ts:49` | `family/export/csv/route.ts:29`, `persons/[uniqueId]/history/csv/route.ts:39` | student_guardians/guardian_relations — **no tracked DDL** | CSV export | parent | Runtime 500 if table absent (fresh install) | PV |
| E4 | Student↔passes | `gate/verify-pass/route.ts` ("modern permissions table first, fall back legacy location_passes") | `parents/me/children/[childId]/passes/route.ts:29` | `permissions` (**no tracked DDL**) + location_passes (schema.sql:170) | Pass check | auth | Fallback chain; no idempotency | PV |
| E5 | Student↔QR | users.qr_code (schema.sql:50), location_claim_codes (schema.sql:214) | `gate/verify-pass` POST token via `@/lib/qr-token` HMAC | claim codes + signed QR tokens | Scan pre-check | operator | timingSafeEqual verify; scan_nonces DDL 20261025000000 | V |
| E6 | Faculty↔subject allocation | `admin/faculty-wirings/route.ts` (withOutboxTransaction, writes faculty_wirings + domain_outbox) | `faculty/marks/route.ts:32` (faculty_assignments), bus scope `class:` (bus.ts:99 faculty_assignments.active) | faculty_assignments (DDL 20261202000000) | Admin wiring | admin | outbox in-tx | V |
| E7 | Faculty↔timetable | `admin/timetable-slots/route.ts` (writes timetable_slots + course_offerings + class_sections) | faculty/timetable/page.tsx (reads class_periods, NOT timetable_slots) | timetable_slots — **no DDL, no consumers** | Admin matrix | admin | see INTG-08 | PV (matrix is orphan; class_periods path is live) |
| E8 | Faculty↔attendance | `faculty/attendance/take` / `confirm` / `lock` | `faculty/attendance/roster/route.ts`, hod corrections | attendance_records + attendance_daily (trigger recompute, 20271230000016) | Class session | faculty/class-coordinator | lock: withTransaction (`lock/route.ts:53`); take: dedupe upsert | V |
| E9 | Academic calendar↔attendance | location_holidays (schema.sql:1395) | `server/services/scan/record.ts` (holiday-aware scan), `api/calendar/today`, `api/gates/schedule/*` | location_holidays(date) | Scan/schedule read | — | — | V |
| E10 | Timetable↔faculty availability | faculty_assignments.active flag (20261202000000) | bus.ts:99 class-scope resolution; student/timetable route:187 | faculty_assignments | Scope resolution | — | — | PV (availability model implicit) |
| E11 | Timetable↔classroom allocation | `admin/timetable-slots` room_code column | **none found** | timetable_slots.room_code only | Admin | admin | Orphan producer, INTG-08 | B |
| E12 | Attendance↔disputes | `student/attendance/dispute` (file), faculty `student-disputes/route.ts:54` reads attendance_disputes | hod corrections resolve (`[id]/resolve/route.ts:37`) | attendance_disputes + universal disputes (20270124000001, status CHECK open/reviewed/resolved/rejected) | Student appeal | student/faculty | **No notify-to-reviewer on filing** (gap, INTG-10) | PV |
| E13 | Attendance↔condonation | `api/attendance/condonation/` + `[id]` | sysadmin attendance page | condonation store | HOD request | hod | sampled only | PV |
| E14 | Attendance↔marks/exam eligibility | `cron/exam-eligibility-manifest/route.ts:62-83` (attendance_records 6-mo %, rule from system table, default 75%) | `admin/analytics/alyze/route.ts` only; **no student-side consumer** | exam_eligibility_manifests (DDL created at runtime by the cron route itself, line 100) | Cron (registered in setup-crons.sh:139) | cron secret | Manifest recompute is idempotent | PV |
| E15 | Leave↔guardian approval | leave_requests (20270115000001:136-157, parent_acknowledged_by/at) | `api/parent/leave/*` + `cron/leave-chain` (TTL reminders/escalation/auto-expiry, registered setup-crons.sh:154) | DRAFT→WARDEN_APPROVED→PARENT_ACKNOWLEDGED→GATE_ISSUED state machine | Warden/parent tap | role | reminders+escalation in cron | V |
| E16 | Leave↔gate verification | `gate/verify-leave-chain/route.ts:38-52` reads leave_requests | gate manual-override flow | status GATE_ISSUED + gate_jwt | Gate override | operator | Window predicate `from_ts<=$from AND to_ts>=$to` = full-cover semantics (INTG-16) | V |
| E17 | Passes↔gate scanning | `gate/scan` → `record.ts` (consumes permissions row, updates location_passes, mess_tokens) | `record.ts:631-705` | permissions/location_passes/mess_tokens | Operator scan | operator + per-gate rate limit | processed_events ON CONFLICT idempotency (record.ts:915) | V |
| E18 | QR↔identity verification | users.qr_code + scan_nonces + claim codes | `gate/verify-face`, `gate/verify-thumbprint`, `gate/verify-pass` | HMAC tokens, nonces | Scan pre-check | operator | nonce single-use | V (sampled) |
| E19 | Visitor registration↔visitor pass | `family/visitor/request` writes visitor_passes (DDL 20280101000001:38) | `visitor-passes/validate/route.ts` | visitor_passes | Family request | family | — | V |
| E20 | Visitor pass↔gate entry/exit | gate/verify-face + record.ts | visitor_logs (schema.sql:158, idx user/status) | visitor_logs + movement_logs | Scan | operator | dedupe via E17 | V |
| E21 | Gate devices↔gate registry | `gate/devices/route.ts`; location_devices read by 5 routes (gate/events:77, supervisor/gates/hardware-health:15, mess/serve:43…) | device-push, ping | location_devices — **no tracked DDL** (legacy gate_devices renamed 20280120000001) | Device poll | operator | Runtime-only existence | PV |
| E22 | Gate events↔movement logs | record.ts inserts movement_logs + domain_outbox GATE_PUNCH | movement_logs consumers (dashboard, gate-reconcile cron registered setup-crons.sh:128); GATE_PUNCH consumers: worker/autonomous-orchestrator.js:201, presence/reconciliation-engine.ts:64 | movement_logs (schema.sql:117, 6 hot indexes incl. composite user/ts, location/ts) | Scan commit | operator | FOR UPDATE occupancy lock (record.ts:552), idempotency gate | V |
| E23 | Guard assignments↔security shifts | `security/shifts/publish/route.ts:46-70` (insert security_shifts ON CONFLICT(shift_date,template_id); copy-forward shift_post_assignments from t-7d) | checkin migration 20271230000014; guard-ping-check job (worker/index.mjs:298, 2-min) | security_shifts / shift_post_assignments DDL 20270131000015 | Supervisor publish | supervisor/admin/sysadmin (publish:108) | ON CONFLICT upsert | V |
| E24 | Security shifts↔handover | shift_handover_requests DDL 20270131000025 | `security/shifts/handover/route.ts:13-46` + `[id]` | shift_handover_requests.shift_id FK cascade | Guard tap | operator | — | V |
| E25 | Security presence↔supervisor dashboard | guard_live_location (20270131000015) | supervisor/team/assignments, supervisor/workers, supervisor/reports/csv (read security_shifts + guard_live_location) | guard_live_location(operator_id, recorded_at) PK | Guard ping | supervisor | guard-ping-check 2-min sweep | V |
| E26 | Notifications↔workflows | bus.ts publishNotification (34 call sites, e.g. shifts/publish:71) | inbox reads `.from('notifications')` (db.ts:1057); channel queues drained by worker notification-dispatch (30s) + cron/dispatch-notifications | notifications + 3 channel queues (schema.sql:238-291) | Business event | role-scoped | **No dedup key; 'person'/'guardian' recipient_type violate CHECK → rows dropped, bus still counts delivered (INTG-01/07)** | B |
| E27 | Audit logs↔sensitive mutations | addAudit (db.ts), logAuditEvent (audit.ts), recordMutationAudit middleware, withOutboxTransaction audit_trail insert | audit_logs consumers + sysadmin audit UI; audit-chain cron self-heals audit_chain (DDL created at runtime, cron/audit-chain:29) | 4 parallel stores: audit_logs / audit_trail / audit_events / audit_chain | Every mutation | — | append-only; chain verified by cron | V |
| E28 | Reports↔source-of-truth | `cron/reports/route.ts` (generated_reports DDL 20261203000002, sendEmail, logAuditEvent) | sysadmin reports UI | generated_reports + saved_report_definitions | **cron route not registered anywhere** (INTG-05) | cron secret | — | PV |
| E29 | Scheduled jobs↔business records | worker/index.mjs:257-326 (38 interval jobs incl. outbox-relay, shift-auto-close, attendance-sub-threshold) + setup-crons.sh (14 POST crons) | business tables per job | job contracts per family | interval/cron | CRON_SECRET gate (worker/index.mjs:73) | runJob lock (index.mjs:195) | PV |
| E30 | User permissions↔protected operations | withAuthorization(requiredRole) (shifts/publish:108), requireCronAuth, entityAuthorization/delegation resolver | 20+ api routes | users.role CHECK (schema.sql:45, redefined by 6+ migrations; latest wins) | Request | RBAC + delegation (faculty_delegations 20270205000001) | — | V |

Discovered beyond the 30 (added):
- **E31 GATE_PUNCH→autonomous orchestrator**: record.ts:979 `void dispatchAutonomousEvent({GATE_PUNCH})` (imports worker/autonomous-orchestrator.js into the Next bundle) → orchestrator.js:201 handles, seeds deadline_watches (orchestrator.js:328) — contract conflict, INTG-02. V (edge exists) / B (watch seeding, INTG-02).
- **E32 Outbox relay fan-out**: withOutboxTransaction (kernel/outbox.ts:24) → worker/jobs/outbox_relay.js (Redis XADD + ring buffer, registered index.mjs:315) + autopilot-outbox-bridge (index.mjs:326). Live relay matches live table shape; TS stub does not (INTG-06).
- **E33 Mess tokens single-use**: mess_tokens (user_id, mess_day_id) live partial index (20270131000006:37) consumed by record.ts:690-705 updates. V.
- **E34 vp_flags/delegations**: vp_flags DDL 20270129000010; two overlapping delegation stores — `delegations` (20270115000001, used by middleware/entityAuthorization + principal decisions) vs `faculty_delegations` (20270205000001, used by delegation-resolver + faculty gatekeeper). Duplicate source of truth for "who acts for whom" (INTG-13).

Disconnected producers / missing consumers / duplicate truth:
- Disconnected producer: `admin/timetable-slots` (E11/E31-class) — writes nobody reads.
- Missing consumer: exam_eligibility_manifests student side (E14).
- Duplicate truth: 4 audit stores (E27), 2 delegation stores (E34), 3 domain_outbox shape definitions (INTG-11).
- No circular dependency found among sampled edges.

## 2. Events/notifications/jobs report

### 2.1 Notification machinery (two parallel systems)

| System | Entry | Store | Channels | Dedup | Retry | Dead-letter |
|--------|-------|-------|----------|-------|-------|-------------|
| Legacy | `addNotification` (db.ts:2148) | notifications only (channels hardcoded `{in_app}`, db.ts:2167) | in_app only | none (id = `notif-<ts>-<rand4>`) | none | none |
| Bus | `publishNotification` (lib/notifications/bus.ts:124) → sendNotification (lib/notification-service.ts:~350) | notifications + channel queues on 'push'/'sms'/'email' | templated (regex `{{key}}` substitution) | none | worker notification-retry (5-min) | queue status CHECK …'dead_letter' (schema.sql:264) |
| Outbox | withOutboxTransaction → domain_outbox | event bus for ECA workflows | via worker outbox-relay → Redis XADD / SSE ring | processed_events idempotency at producer | 5-retry exp backoff | DEAD_LETTER + sysadmin alert (worker/jobs/outbox_relay.js:226-232) |

Recipient selection: bus resolves `role:`, `global`, `mess`, `user:`, `dept:`, `class:`, `hostel:` (bus.ts:38-99). Role-based delivery: 'all'/'role' rows in notifications (schema.sql:244).

### 2.2 Should-notify vs actually-notify — gap list

| Operation | Expected notification | Actual | Verdict |
|-----------|----------------------|--------|---------|
| Shift publish (security/shifts/publish:66-81) | Notify every assigned guard + supervisor | Notifies ONLY operators copied from 7-days-ago shift; supervisor never notified; new operator (no 7-day history) never notified | GAP |
| shift-auto-close marks guards no_show (worker/jobs/shift_auto_close.js) | Alert guard + supervisor | No notification, no audit row | GAP |
| Dispute filing (student/attendance/dispute, api/disputes) | Notify reviewing authority | No addNotification/publishNotification at filing | GAP |
| Outbox DEAD_LETTER alert (outbox_relay.js:229-232) | Critical in_app to ops | INSERT omits recipient_id (NOT NULL, schema.sql:245) → alert insert always fails; "fault-isolated" log only | GAP/BROKEN |
| addNotification('guardian', …) (db.ts validator accepts 'guardian') | Guardian delivery | 'guardian' not in recipient_type CHECK (schema.sql:244) → insert fails, swallowed at db.ts:2176 | BROKEN |
| Bus fan-out (every scoped publish, 34 call sites) | Per-recipient row | recipientType 'person' (bus.ts:35,104) not in CHECK → insert fails, sendNotification returns in-memory object (treated as truthy), bus counts delivered, queue FK (notification_id → notifications) also fails channel inserts | BROKEN (INTG-01) |
| Leave-chain reminders (cron/leave-chain) | Warden/parent reminders | Cron writes reminders — registered ✓; consumer verified, write path sampled only | PV |

### 2.3 Jobs — registration map

- Worker interval registry (worker/index.mjs:257-326): 38 jobs incl. `notification-dispatch` 30s, `notification-retry` 5m, `outbox-relay` 30s, `autopilot-outbox-bridge` 30s, `shift-auto-close` 5m, `guard-ping-check` 2m, `attendance-sub-threshold` 24h, `presence-reconcile` 5m, `sos-*` 30s. All wired to worker/jobs/*.js.
- Host crons (scripts/setup-crons.sh): 14 POST /api/cron/{audit-rotate, expire-passes, sla-breach, alerts-eval, gate-reconcile, mess-reconcile, complaint-triage, exam-eligibility-manifest, birthday-check, leave-chain, audit-chain, register-open, faculty-review, class-message-release}.

**Unregistered-artifact list (P1, INTG-05)** — cron routes under `src/app/api/cron/` with zero references in scripts/, worker/, k8s/, systemd/, compose/:
`academic-automation, assignment-due-reminders, class-confirmation-prompts, class-issue-aggregation, class-reminders, class-review-prompt, complaint-sla-sweep, dispatch-notifications, face-time-reconcile, mess-event-tokens, mess-finalize, mess-no-show-check, mess-reminder, mess-review-digest, mess-review-retention, mess-token-cleanup, reports, silence-ticker` (18 routes).
Impact: in host-cron-only deployments the SMS/email/push queues only drain via worker (if worker runs); `silence-ticker` (1-min deadline sweep) and `face-time-reconcile` (1-min policy sweep) have **no** scheduler at all → deadline_watches never BREACH-marked, face-time flags never computed.

**Orphaned artifact**: `src/workers/outbox-relay.ts` — imported nowhere (grep: only its own claimOutboxBatch user is kernel/outbox.ts). Broken by contract: claims `SELECT … tenant_id … WHERE status IN ('PENDING','RETRYING')` and writes `status='RETRYING'`; live table (20270131000056, created first ⇒ effective) has no tenant_id and CHECK excludes RETRYING. If anyone registers it, every tick throws (INTG-06).

### 2.4 Event consumers

| Event | Producer | Consumers |
|-------|----------|-----------|
| GATE_PUNCH (domain_outbox) | record.ts:933 | worker outbox-relay → Redis/SSE; orchestrator.js:201 (direct dispatch from record.ts:979); reconciliation-engine.ts:64 |
| DEADLINE_BREACHED | silence-ticker via withOutboxTransaction | outbox-relay (generic) |
| automation_workflows (json-logic) | seeded 20271225000002 | TS relay claims evaluation; **JS relay marks rows SENT without evaluating** (worker/jobs/outbox_relay.js comment says it evaluates "when present" — code path only updates status) → declarative ECA rules effectively no-op in the live relay (PV, verify runtime) |
| movement_logs reads | record.ts | dashboard (db.ts:2190+), gate-reconcile cron, cleanup-movement-logs job |
| attendance_disputes | student dispute | faculty roster, hod corrections |
| leave chain | leave_requests | cron/leave-chain, gate/verify-leave-chain |

## 3. DB integrity report

Schema of record = database/schema.sql (1736 lines) + database/migrations/* (300+ files) + bootstrap.sql. Findings (family | tables | schema evidence | code evidence | finding):

| Family | Tables | Schema evidence | Code evidence | Finding |
|--------|--------|-----------------|---------------|---------|
| passes (modern) | permissions | **no CREATE TABLE anywhere in repo** (full-repo grep) | 20+ raw-SQL refs (record.ts:631, home/live:39, hod/os/state:618…), seed_demo_operations.sql:53 | P1 — core gate table has untracked DDL; fresh bootstrap cannot serve gate verify-pass |
| passes (legacy) | gate_passes→location_passes | location_passes DDL schema.sql:170; gate_passes only in old triggers/policies (20260101000004, 20261022000004) | E4 fallback | OK after rename; legacy refs are replay-order-safe (OID-tracked) |
| gate registry | gates→locations | locations DDL schema.sql:22; rename 20280120000001; **no compat view** | 11 files still `.from('gates')` (api/gates, attention/queue:228, occupancy/presence-matrix:23, admin/digital-twin:16, users/me/gate, gate/stream, occupancy service, health, backup, db.ts) | P0/P1 drift — those endpoints fail on any DB where rename migration applied |
| gate devices | location_devices, location_device_events | **no tracked DDL** (gate_devices DDL absent pre-rename too) | 5 consumer routes (gate/events:77, supervisor/gates/hardware-health:15, mess/serve:43…) | P1 reproducibility risk |
| security shifts | security_shifts, shift_post_assignments, guard_live_location, shift_handover_requests | DDL 20270131000015 + 000025, UNIQUE(shift_date,template_id), status CHECKs | publish/resolve/handover routes + 2 worker jobs | VERIFIED; shift_auto_close non-transactional two-statement update (P2) |
| attendance | attendance_records, attendance_daily, attendance_disputes | schema.sql:1260 + trigger 20271230000016 (attendance_daily producer fixed — previously no writer) + 20270116000002 | take/lock/confirm + faculty roster + hod corrections | VERIFIED; daily aggregate now trigger-populated |
| leave | leave_requests | 20270115000001:136, 7-state CHECK, FKs to users | cron/leave-chain + gate/verify-leave-chain + parent/leave | VERIFIED; full-cover window semantics (P3, INTG-16) |
| guardians | guardian_relations, student_guardians | **no tracked DDL** | 3 routes (passes/[passId]/status:49, family/export/csv:29, persons/[uniqueId]/history/csv:39) | P1 — fresh install 500s |
| notifications | notifications, 3 channel queues | schema.sql:238-291; recipient_type CHECK ('user','role','department','all','parent'); recipient_id NOT NULL no default; block_key added 20261231…/20270118; event_type/scope/actor_role 20270131000006 | bus.ts emits 'person'; db.ts:2157 accepts 'guardian'; outbox_relay.js DLQ insert omits recipient_id | P0/P1 enum drift ×3 (INTG-01/05/07) |
| outbox | domain_outbox | **3 conflicting CREATE TABLEs**: 20270131000056 (UUID, attempts, next_retry_at, last_error; CHECK no RETRYING) → 20270131000059 (no next_retry_at) → 20270203000000 (BIGSERIAL, tenant_id, retry_count). IF NOT EXISTS + version order ⇒ 0056 wins, others no-op | live worker matches 0056; TS stub matches none; kernel/outbox.ts comment says "live table has no tenant_id" corroborating | P2 replay-order fragility (INTG-11) |
| deadline watches | deadline_watches | 0056: no tenant_id/assigned_role; watch_type CHECK = (CURFEW_RETURN, SLA_ESCALATION, SEMESTER_TRANSITION, CIRCULAR_EXPIRY, PASS_EXPIRY) | orchestrator.js:328 inserts (tenant_id, 'LATE_CHECKIN', assigned_role); silence-ticker SELECTs tenant_id + .catch(()=>[]); kernel/outbox.ts adapts correctly | P0/P1 split contract (INTG-02) |
| audit | audit_logs, audit_trail, audit_events, audit_chain | audit_logs schema.sql:291; audit_trail 20271130000001 (tenant_id default); audit_events 20270115000001; **audit_chain DDL only inside cron route** (cron/audit-chain:29) | addAudit/logAuditEvent/recordMutationAudit/withOutboxTransaction all four paths | P2 duplicate truth; chain table unbootstrapped outside cron |
| delegations | delegations vs faculty_delegations | both DDL'd (20270115000001:109, 20270205000001) | middleware/entityAuthorization + principal decisions use one; delegation-resolver + gatekeeper use the other | P2 duplicate truth (INTG-13) |
| users/roles | users | role CHECK redefined in ≥6 migrations (20261009, 20261011, 20261022, 20261110…) — latest wins; bus queries `users.active` — no `active` column in schema.sql users DDL (verify live) | bus.ts:45, role literals across RBAC.md | P3 drift risk; `active` may be migration-added — check live |
| hot-path indexes | movement_logs, notifications, domain_outbox, leave_requests, disputes, security_shifts | composite indexes present and matching queries (idx_mlogs_user_timestamp, idx_notif_recipient, idx_domain_outbox_relay partial, idx_leave_status, idx_disputes_open partial) | corresponding SELECTs | OK for sampled families |
| transaction boundaries | multi-table mutations | record.ts: idempotency+outbox single withTransaction ✓; faculty lock withTransaction ✓ | shifts/publish multi-INSERT loop no tx; shift_auto_close 2 UPDATEs no tx; leave-chain cron 4 statements no tx | P2 crash-window inconsistencies |

FK/cascade risks: shift_post_assignments/guard_live_location CASCADE on security_shifts delete (by design); notification queues CASCADE on notification delete (drops pending sends with parent — acceptable); disputes CASCADE on users delete (orphan-safe); location_passes.user_id FK SET NULL (schema.sql) — orphans become anonymous passes; no ON DELETE on `permissions` verifiable (DDL absent).

## 4. Findings

### P0/P1 (detailed)

**INTG-01 | P0 | PARTIALLY_VERIFIED | Scoped notification bus emits recipient_type 'person' — violates CHECK; all scoped fan-out silently dropped**
- Evidence (producer side): `src/lib/notifications/bus.ts:104,293` — resolveScopeMembers returns `recipientType: "person"` for user/dept/class/hostel/mess scopes; `publishNotification` (bus.ts:124) passes it to `sendNotification(type, userId, 'person', …)`.
- Evidence (consumer/DB side): `database/schema.sql:244` — `recipient_type … CHECK IN ('user','role','department','all','parent')`; no later migration extends it (checked all migrations). Historical fix 20261030000004:107 explicitly retired 'person' in favor of 'user'. `notification-service.ts:369,395-400` writes recipient_type into the CHECK'd column and swallows the insert error ("returning memory instance"), so `publishNotification` counts the in-memory object as delivered and then UPDATEs zero rows (bus.ts:155-158).
- Expected: one persisted notifications row per resolved member (recipient_type='user'), counted deliveries ≥ inserted rows.
- Observed (static): insert must fail CHECK ⇒ zero rows persisted, positive delivery count, channel queue FK inserts also fail (notification_id absent).
- Impact: every scoped event — class announcements, shift assignments, mess menus, role broadcasts (34 call sites) — is lost on DB-backed delivery; only in_app memory returns mask it.
- Correction: map 'person'→'user' in resolveScopeMembers (one-line fix, bus.ts); add a regression test asserting a persisted row for a class-scope publish; assert `delivered` equals inserted-row count.

**INTG-02 | P0 | VERIFIED_STATIC | deadline_watches contract split across three writers — LATE_CHECKIN watches can never be seeded or swept**
- Evidence (producer 1, broken): `worker/autonomous-orchestrator.js:328` inserts `(tenant_id, watch_type, entity_id, assigned_role, due_at, status)` with watch_type 'LATE_CHECKIN'.
- Evidence (schema): `20270131000056` — live deadline_watches has **no** tenant_id/assigned_role columns and watch_type CHECK excludes 'LATE_CHECKIN' (only CURFEW_RETURN, SLA_ESCALATION, SEMESTER_TRANSITION, CIRCULAR_EXPIRY, PASS_EXPIRY).
- Evidence (producer 2, silent): `src/lib/presence/silence-ticker.ts:16-20` SELECTs `tenant_id, assigned_role` and wraps in `.catch(() => ({ rows: [] }))` → any SQL error yields 0 swept rows forever.
- Evidence (producer 3, correct): `src/lib/kernel/outbox.ts` (withOutboxTransaction) explicitly adapts to the live shape (comment: "live table has no tenant_id/assigned_role columns").
- Expected: GATE_IN seeds a LATE_CHECKIN watch; 1-min ticker sweeps OPEN past-due to BREACHED and escalates.
- Observed: orchestrator insert fails (unknown columns + CHECK); ticker no-ops; the compliant kernel path works but nothing feeds it LATE_CHECKIN.
- Impact: bunking/late-return detection and its escalation chain are dead; curfew watches may work only via the kernel path.
- Correction: either migration extending deadline_watches (tenant_id nullable, assigned_role, +LATE_CHECKIN in CHECK) or rewrite orchestrator/ticker to the live 0056 contract; remove the `catch(() => [])` swallow (log + alert).

**INTG-03 | P0/P1 | VERIFIED_STATIC | Post-rename drift: 11 source files still read `.from('gates')` after gates→locations rename**
- Evidence (schema side): `20280120000001_rename_gates_to_locations.sql` — `ALTER TABLE public.gates RENAME TO locations`; migration header itself warns code updates are "separate"; **no compat view created** (checked all 2028* migrations).
- Evidence (code side): `api/gates/route.ts:37`, `api/gates/[id]:22`, `attention/queue:228`, `occupancy/presence-matrix:23`, `admin/digital-twin:16`, `users/me/gate`, `gate/stream`, `server/services/occupancy/occupancy.ts`, `lib/health.ts`, `lib/backup.ts`, `lib/db.ts`.
- Expected: all reads use locations.
- Observed: 11 files target a table that no longer exists post-migration ⇒ supervisor occupancy matrix, gate live stream, health, backup endpoints 500/404 on migrated DBs.
- Impact: supervisor dashboard and ops tooling broken on any DB where the rename ran (prod per align-schema migration record @ bca4818b).
- Correction: rename remaining refs to locations (grep list above); keep `.from('gates')` out of new code via a lint rule or schema-drift script.

**INTG-04 | P1 | VERIFIED_STATIC | `permissions` (modern pass store) has no tracked DDL — gate pass verification irreproducible from repo**
- Evidence: full-repo grep — no `CREATE TABLE … permissions` anywhere (database/, db/, autopilot/, backend/, services/, src/). Heavy consumers: record.ts:631 (UPDATE permissions), home/live:39, hod/os/state:618, verify-pass fallback, seed_demo_operations.sql:53.
- Expected: DDL in migrations so bootstrap.sql+schema.sql+migrations replay yields a working gate stack.
- Observed: table exists only in live/Supabase instances (studio-created).
- Impact: fresh deploys cannot run verify-pass/pass flows; `scripts/check-schema-drift.sh` is the only safety net and needs a live DB.
- Correction: extract `pg_dump --schema` of permissions/gate_passes/location_devices/guardian_relations/duty_roster/system_config into a new migration.

**INTG-05 | P1 | VERIFIED_STATIC | 18 /api/cron routes registered by no scheduler; outbox DLQ alert unsendable**
- Evidence: §2.3 unregistered list (18 routes, verified by grep across scripts/worker/k8s/systemd/compose). `cron/dispatch-notifications` self-documents the queue-drain history; `silence-ticker`/`face-time-reconcile` claim 1-min cadence with no timer anywhere.
- DLQ alert: `worker/jobs/outbox_relay.js:229-232` INSERTs notifications without recipient_id (NOT NULL, schema.sql:245) → every DEAD_LETTER alert fails its own insert.
- Impact: in host-cron-only deploys queues may never drain; face-time flags and deadline escalations never fire; ops loses all DLQ visibility.
- Correction: add the 18 routes to setup-crons.sh (or worker intervals); give the DLQ alert a valid recipient (recipient_type 'role', recipient_id 'sysadmin'); add `next_run` heartbeat check.

**INTG-06 | P1 | VERIFIED_STATIC | Orphaned, contract-broken TS outbox relay duplicates the worker relay**
- Evidence: `src/workers/outbox-relay.ts` (SETs status 'RETRYING', SELECTs tenant_id) — not imported by anything (grep); live relay `worker/jobs/outbox_relay.js` matches the effective 0056 table. `src/lib/kernel/outbox.ts:claimOutboxBatch` (shared by the stub) SELECTs `tenant_id` — an error against the live table.
- Impact: two divergent relay implementations; the TS one would corrupt/retry-loop if registered (CHECK violation → exception in catch → infinite RETRYING attempts).
- Correction: delete src/workers/outbox-relay.ts or re-point it at the JS relay; fix claimOutboxBatch to the live column set.

**INTG-07 | P1 | VERIFIED_STATIC | addNotification accepts 'guardian' recipient type the DB rejects**
- Evidence: `db.ts:2157` validator whitelist includes 'guardian'; `schema.sql:243` CHECK excludes it; insert failure swallowed at db.ts:2176.
- Impact: every guardian-targeted notification (leave approval asks, pass alerts) is silently dropped.
- Correction: add 'guardian' to the CHECK (migration) or map to 'user' + guardian relation; stop swallowing the error.

**INTG-08 | P1 | VERIFIED_STATIC | timetable-slots matrix is an orphan producer; classroom allocation has no consumer**
- Evidence: `admin/timetable-slots/route.ts` GET/POST/PATCH `public.timetable_slots` (+course_offerings, class_sections); no DDL for timetable_slots in any tracked SQL; zero readers (student/faculty timetable pages use class_periods/faculty_assignments/course_enrollments — see E2/E7).
- Impact: room_code/classroom allocation (E11) written but never consumed — schedule conflicts undetected; the admin UI writes to a table that may not exist on fresh installs.
- Correction: either wire class_periods generation from timetable_slots (consumer) or mark the matrix deprecated; add DDL.

**INTG-09 | P1 | VERIFIED_STATIC | guardian_relations / student_guardians queried without tracked DDL**
- Evidence: `passes/[passId]/status:49`, `family/export/csv:29`, `persons/[uniqueId]/history/csv:39`; no CREATE TABLE anywhere.
- Impact: family/pass-status CSV routes 500 on fresh bootstrap.
- Correction: fold into INTG-04 DDL backfill.

**INTG-10 | P1 | VERIFIED_STATIC | Notification gap: shift ops and dispute filing emit no notifications**
- Evidence: §2.2 table (shift publish only notifies copied operators; auto-close no_show silent; dispute filing silent).
- Impact: guards miss assignments, supervisors miss no-shows, reviewers never see disputes until manual check.
- Correction: publishNotification to shift operator set (all assignments, not just copied), supervisor on auto-close, authority role on dispute filing.

### P2/P3 (compact)

| ID | Sev | Title |
|----|-----|-------|
| INTG-11 | P2 | domain_outbox defined 3 incompatible ways (0056/0059/0203); IF NOT EXISTS + replay order silently picks 0056; 0203/0059 columns (tenant_id, retry_count, locked_at) never exist |
| INTG-12 | P2 | shift_auto_close: two non-transactional UPDATEs (shift closed, assignments not) + no audit on no_show |
| INTG-13 | P2 | Two delegation stores (delegations vs faculty_delegations) — parallel "who acts for whom" truth |
| INTG-14 | P2 | Four audit stores (audit_logs/audit_trail/audit_events/audit_chain); audit_chain DDL exists only inside its cron route |
| INTG-15 | P2 | JS outbox relay marks rows SENT for automation_workflows without evaluating json-logic (stated "would go here") — declarative ECA no-op |
| INTG-16 | P3 | verify-leave-chain window predicate requires leave to fully cover query window; partial overlap reports invalid → forced manual override |
| INTG-17 | P3 | users.role CHECK redefined in 6+ migrations; bus queries `users.active` — column absent from schema.sql users DDL (verify live) |
| INTG-18 | P3 | notifications id = timestamp+4 rand bytes, no idempotency key — retry paths can duplicate in_app rows |
| INTG-19 | P3 | exam_eligibility_manifests: student-facing exam UI never reads eligibility; only admin analytics consumes |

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

## 6. RUNTIME_REQUIRED backlog

1. `psql` live DB: dump DDL of `permissions, gate_passes, location_devices, guardian_relations, student_guardians, duty_roster, system_config, timetable_slots` → new migration (INTG-04/08/09).
2. Live-check `notifications.recipient_type` CHECK and `users.active` column (schema.sql may lag prod).
3. Run `scripts/check-schema-drift.sh` against PROD_DATABASE_URL (scratch replay) — validates all DDL claims above.
4. Execute each of the 18 unregistered cron routes once with CRON_SECRET; confirm 200 + register schedulers.
5. Register a failing outbox event; verify DEAD_LETTER + ops alert lands (after INTG-05 recipient fix).
6. Replay migrations on scratch PG in version order; confirm domain_outbox/deadline_watches/processed_events effective shapes = 0056.
7. Exercise TC-INTG-08/11 (dedupe idempotency) under concurrent kiosk load.
8. Confirm declarative automation_workflows rules actually evaluate (INTG-15).

## 7. NOT_INSPECTED within package + why

**Sampled, not exhaustive**, per work-package priority (gate/attendance/security/notifications/jobs families first):
- Mess families (10 cron routes + tokens/polls) — registered-vs-unregistered checked, internal logic not read.
- TPO (placement) family, autopilot missions/agent-loop internals, chat-group-sync, SLO/infra snapshots — jobs registered, business logic not audited.
- RLS policy matrix per table — only grant/RLS-enable presence checked; policy predicates not reviewed.
- Condonation approval consumer (E13), class-coordinator approvals, exam branch flows — route existence verified, not read end-to-end.
- `backend/`, `services/`, `universityos/`, `integrated-university-platform/` subtrees — not part of the Next.js runtime; excluded (DDL search covered them; no CREATE TABLE found except autopilot missions).
- Enum drift for users.role across the 6 redefining migrations — latest-wins assumed, not diffed line-by-line.
- 24 of 38 worker jobs' internal SQL — only the security/attendance/notification-adjacent ones (outbox_relay, shift_auto_close, guard_ping_check, dispatch/retry) were read.

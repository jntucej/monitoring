# 12 — ROLE-ROUTED INTEGRATION GOVERNANCE: ARCHITECTURE DESIGN + IMPLEMENTATION PLAN
Companion to the D-001..D-029 integrity audit. Status: DESIGN ONLY — no code, migration, DDL, config or data change has been made. This document is the authorization gate for the implementation phases that follow.

Decision D-001 (canonical enrollment): CONFIRMED per audit instruction — enrollment is established through `student_details.class_id → classes.id`. Department identifiers are used only to VALIDATE consistency of that link, never to substitute for it.

============================================================
1. REUSE AUDIT (what already exists in CEJOS)
============================================================

| Spec requirement | Existing mechanism | Location | Decision |
|---|---|---|---|
| Transactional outbox | `domain_outbox` (id, event_type, payload, status, attempts, next_retry_at, last_error, created_at, processed_at, idempotency_key) + `withOutboxTransaction(fn, outboxEvent, deadlineWatch?, auditEntry?)` ACID wrapper | `src/lib/kernel/outbox.ts` (+ legacy copy `src/lib/cej/outbox.ts`) | REUSE — all new writes that mutate academic entities go through this wrapper; no parallel event bus |
| Outbox consumer | Worker relay claiming batches, dispatching by event_type (in-process ring buffer or Redis), dead-lettering | `worker/jobs/outbox_relay.js` | EXTEND — add one handler type for `integrity.changed` events; relay already dedupes on (tenant, event_type) |
| Cron + auth | `requireCronAuth(req)` + POST-only cron routes, bounded to operator scope | `src/app/api/cron/*` (e.g. class-issue-aggregation) | FOLLOW CONVENTION — reconciliation scan = new cron route with cron secret |
| Issues + aggregation with idempotent uniqueness | class-requests / class_level_issue: "one open issue per (class, topic) — partial unique index is the no-duplicate guarantee even under race"; agent CREATES issues and links, never resolves/closes; actor_type='agent' audit events | `src/lib/class-requests`, `src/app/api/cron/class-issue-aggregation` | MIRROR the same discipline on `integrity_issues.issue_key` (UNIQUE partial index) and "agent creates, human/verification resolves" |
| Authorization chain | `withApiChain(handler, {route, auth, requiredRole, rateLimit, resourceType/operation})` + `withMutationGuard(requiresStepUp)` + trusted-header HMAC (`x-mw-signature`) | `src/lib/api-chain`, `src/server/http/mutation-guard`, `src/middleware/authorization` | REUSE for all new issue APIs — no second role/permission model |
| Audit + approval | `audit_trail` (5-link closed-loop via `withOutboxTransaction`), step-up, quorum, approval workflows | `src/server/http/response`, `src/lib/permission-*`, approval/step-up routes | REUSE for correction + verification events; high-impact/bulk corrections require existing step-up/quorum |
| DB pool + RLS GUC | `query()` sets `app.current_user_id/role` GUCs when called with options; some call sites omit them (audit BLOCKED-1) | `src/lib/postgres.ts` | KNOWN RISK — see §7 security |
| Departments, classes, users, student_details, faculty_assignments, class_rosters, hostel_* | Existing canonical tables | DB | REUSE — no parallel directories (per spec §5) |

NOT REUSED / AVOIDED:
- `src/lib/integrations/hr-sync.ts`, `src/lib/ldap.ts`, `src/lib/cejos/proposal-data.ts` use the pre-existing `integration_adapters/integration_configs/integration_logs` tables — that is the EXTERNAL-connector vocabulary (LDAP/HR). The new system must NOT collide with it: new tables use the `integrity_` and `integration_contract_` prefixes as specified, and no writer to `integration_*` legacy tables is touched.
- `reference-contracts.ts` (monitoring infographics) — unrelated to academic integrity; untouched.

============================================================
2. TABLE DESIGN (logical → concrete, matching repo conventions)
============================================================
Convention notes from inspection: 491 migrations under `database/migrations/`, numeric timestamp prefix; idempotent style; superuser-run backfill files; RLS policies named `<table>_<scope>_*`; GUC-based role scoping; `tenant_id` defaults to `00000000-0000-0000-0000-00000000`.

### 2.1 integration_contracts (the registry — §2 of spec)
```
id            uuid PK default gen_random_uuid()
tenant_id     uuid not null default '0000…0000'
contract_key  text not null        -- stable, e.g. 'student.class-enrollment'
entity_type   text not null        -- 'student' | 'faculty' | 'class' | 'department' | 'hostel_room' | …
relationship_type text not null    -- 'enrollment' | 'department' | 'subject-assignment' | 'class-assignment' | 'hostel-allocation' | 'role-scope' | 'academic-year'
requirement   text not null        -- 'required' | 'optional' | 'conditional'
condition     jsonb               -- when conditional: {"when":"student.student_type='hosteller'","requires":"hostel_allocation"}
canonical_source text not null     -- table.column that is the source of truth, e.g. 'student_details.class_id'
validation_rule text not null      -- executable key: 'exists' | 'fk-valid' | 'canonical-code-match' | 'in-scope' | 'active-window'
cardinality   text                -- '0..1' | '0..n' | '1..n'
owner_role    text not null        -- role that may correct (existing CEJOS role)
escalation_role text
scope_type    text not null        -- 'department' | 'class' | 'hostel' | 'system' | 'self'
correction_policy text             -- 'self' | 'step-up' | 'quorum' | 'approve-chain'
verification_policy text           -- 're-run-detector' | 'fk-check' | 'manual'
version       int not null default 1
is_active     bool not null default true
created_at/updated_at timestamptz
unique (tenant_id, contract_key, version)
```
Seed = version-controlled seed migration with the exact contracts from spec §2 (student→department, student→enrollment, student→role, faculty→department, faculty→class-assignment, faculty→subject, HOD→dept-scope, warden→hostel-scope, class→department, class→academic-year). Each row's validation_rule maps to a detector (2.4). Registry is code + seed data, not a UI-editable freeform store (spec: "comprehensive and version-controlled").

### 2.2 integrity_issues (one persistent issue per stable defect — spec §5)
```
id              uuid PK
tenant_id       uuid
issue_key       text not null      -- canonical dedupe key: '<contract_key>:<entity_type>:<entity_id>:<relationship>'
contract_id     uuid not null → integration_contracts.id
entity_type     text not null
entity_id       uuid not null      -- the affected record (users.id for people; classes.id for structures)
relationship_type text not null
severity        text not null      -- 'critical'|'high'|'medium'|'low'
status          text not null default 'OPEN'
                -- OPEN → ACKNOWLEDGED → IN_PROGRESS → PENDING_APPROVAL → VERIFYING → RESOLVED
                -- alt: REJECTED | ESCALATED | IGNORED_WITH_JUSTIFICATION | REOPENED
evidence        jsonb              -- MINIMAL: detector name, expected vs actual (ids only, no PII payloads)
detected_at     timestamptz not null default now()
last_detected_at timestamptz not null default now()
resolved_at     timestamptz
resolved_by     uuid
assigned_role   text
assigned_scope  text               -- canonical department/hostel/class UUID the assignment is scoped to
assigned_user_id uuid
reopen_count    int not null default 0
unique (tenant_id, issue_key, status='OPEN')  -- partial: one OPEN issue per key; resolution does not block re-detection
```
Idempotency guarantee (spec §4 reconciliation): every detector write is `INSERT … ON CONFLICT (tenant_id, issue_key) WHERE status='OPEN' DO UPDATE last_detected_at` → re-scan refreshes, never duplicates.

### 2.3 integrity_issue_events (immutable history — spec §5)
```
id uuid PK; issue_id uuid → integrity_issues; event_type text ('DETECTED','ASSIGNED','ACKNOWLEDGED','CORRECTION_SUBMITTED','CORRECTION_AUDITED','VERIFIED','ESCALATED','REOPENED','IGNORED','REJECTED');
actor_id uuid; actor_role text; previous_state jsonb; new_state jsonb; details jsonb; created_at timestamptz
```
Insert-only: no UPDATE/DELETE grants for `gate_app`; every state change in 2.2 writes one row here (in the same transaction).

### 2.4 integration_change_events (change intake — spec §5/§4)
```
id uuid PK; tenant_id uuid; entity_type text; entity_id uuid; operation text ('INSERT'|'UPDATE'|'DELETE');
source text ('api'|'csv-import'|'worker'|'direct-sql'|'reconciliation');
transaction_reference text; -- xid::text of the source transaction when available
created_at timestamptz; processed_at timestamptz; processing_status text default 'PENDING'
```
Writers:
- (a) `withOutboxTransaction` wrapper gains an optional `integrationEvents[]` parameter that batch-INSERTs here in the same ACID unit (normal app mutations + outbox events).
- (b) DB triggers — NARROW set only, each a single-line `AFTER INSERT OR UPDATE ON users, student_details, faculty_assignments, class_rosters, classes` that appends one row with `txid()`. No business logic in triggers (spec §4). Triggers are the direct-SQL capture path.
- (c) Reconciliation cron (below) inserts rows with source='reconciliation' when it finds drift with no event on record.
`domain_outbox` additionally receives event_type `'integrity.changed'` so the existing relay can enqueue a cheap detector pass — but per spec boundary, this event-driven path is NOT the integrity authority; the periodic scan is.

### 2.5 relationship_configuration (ONLY non-canonical config — spec §5)
```
id uuid PK; tenant_id uuid; key text; value jsonb; updated_by uuid; updated_at
-- populated ONLY where a value has no canonical home, e.g.:
--  'dept-alias.<uuid>' → canonical department code/alias resolution
```
Explicit rule: department codes/aliases resolve through `departments` first; this table is the overflow, never a second directory.

### 2.6 Detector registry (server, not per-page)
`src/lib/integrity/detectors.ts` — pure functions: `{ contractKey, run(ctx, query): Promise<Detection[]> }`, each implementing one validation_rule key:
- `exists` (row present where required), `fk-valid` (referenced id exists + active), `canonical-code-match` (e.g. department uuid vs code consistency, flag-only), `in-scope` (assignment within owner's authorized scope), `active-window` (academic year validity), `orphan` (no dangling parent).
Detectors NEVER write domain data. They only upsert `integrity_issues` + `integrity_issue_events` (actor='agent').

### 2.7 Reconciliation (spec §4, periodic + idempotent)
New cron route `POST /api/cron/integrity-reconcile` (`requireCronAuth`), default nightly + on-demand:
1. Full-scan mode: run every active contract's detector across the entity population (bounded batch loop, cursor on pk).
2. Drift-scan mode: rows in `integration_change_events` unprocessed older than N minutes → targeted re-detection.
3. Legacy drift: the scan itself is the legacy pass (no separate legacy table).
Output: upserted issues only. Cron emits a summary log line (counts per severity) — no data changes.

============================================================
3. ROLE ROUTING (spec §3/§8 — policy-driven, existing authz)
============================================================
`resolveOwner(contract, entity, issue)`:
1. Contract's owner_role + scope_type → candidate role set (existing CEJOS roles: admin, sysadmin, hod, faculty, warden, principal).
2. Scope narrowing: department scope → the user's authorized department UUIDs (from existing scope tables/policies, NOT a new permission model); class scope → `faculty_assignments`/`classes.class_teacher_id`; hostel scope → warden's authorized hostel (the existing warden mechanism, `is_warden`/`get_warden_hostel` used by the `student_details` RLS policy).
3. If no authorized owner exists for the scope → issue status `OPEN` + `assigned_role = escalation_role` + a separate **ownership-gap** issue (spec: "never silently drop it") assigned to sysadmin.
4. SECURITY INVARIANT (spec §3/§8): assignment writes only `assigned_role/assigned_scope/assigned_user_id` columns; it grants zero privileges. All corrections still pass the normal `withApiChain`/`withMutationGuard` authorization for that correction operation. Routing ≠ authorization.

Severity → routing table (spec §8 examples) is data in `integration_contracts` (owner_role/escalation_role/scope_type/correction_policy), not a hardcoded if/else tree.

============================================================
4. SERVER APIS (spec §6 — before any UI)
============================================================
All under existing conventions (`withApiChain` + `withMutationGuard` where mutating; trusted-header integrity):
- `GET  /api/integrity/issues`       — list, role+scope-filtered (server-side, not UI-only; returns only what the caller's scope permits).
- `POST /api/integrity/issues/ack`   — state machine OPEN→ACKNOWLEDGED (audited).
- `POST /api/integrity/correct`      — permitted correction operation, idempotent, version-guarded (optimistic concurrency on the target row's updated_at), step-up for high-impact/bulk per `correction_policy`.
- `POST /api/integrity/verify`       — re-runs the owning detector over persisted state; RESOLVED only on pass, else stays OPEN/REOPENED with fresh evidence.
- `POST /api/integrity/issues/ignore` — requires `justification` text; writes event, never deletes.
- `GET  /api/integrity/contracts`    — registry read (versioned).
- `GET  /api/integrity/history?entity=` — verification history for a record.
Visibility rule: HOD sees only their department's issues; faculty only their own classes; warden only their hostel scope; sysadmin sees system/technical + unassigned ownership gaps. Scope checks reuse the same helpers the RLS policies use (`app.current_user_role` GUC context).

============================================================
5. WORKBENCH UI (spec §7/§8 — Phase 7–8, after APIs exist)
============================================================
- Admin: new "People & Integrations" section (People directory, Relationship configuration, Integration registry, Integrity issues, Bulk configuration, Change & verification history). People directory = canonical identity tree exactly as sketched (Identity / Role / Department-UUID+code / Academic relationships / Additional / Integration status with required-missing-conflicting + verification history).
- HOD / Faculty / Warden / SysAdmin workbenches: same issue model, scoped server-side; they see only actionable-in-scope issues; faculty can VIEW + request correction (cannot change master ownership) per spec §3 table.
- No dashboard-first build: Phase 7 starts only when Phases 1–6 acceptance conditions pass (spec §10 order).

============================================================
6. IMPLEMENTATION ORDER (concrete, repo-shaped) — matching spec §10 phases 1–10
============================================================
Phase 0 (DONE, this doc + the D-audit): inventory.
Phase 1: write the contract seed list (spec §2 table → rows). Acceptance: every relationship in the D-001..D-029 audit maps to exactly one contract_key; no detector writes domain data.
Phase 2: migration `NNNNNNNNNNNNNN_integration_governance.sql` (tables 2.1–2.5 + RLS policies `integrity_issues_*` scoped exactly like existing `*_gate_app_*` policies + owner_role check function). Acceptance: empty tables + seed contracts; gate_app gets SELECT on issues for its role scope, INSERT/UPDATE only via audited service path; `integrity_issue_events` insert-only for gate_app.
Phase 3: outbox extension (`integrationEvents[]` param), narrow triggers (users, student_details, faculty_assignments, class_rosters, classes), relay handler for `integrity.changed`. Acceptance: a normal API mutation produces 1 change-event row + 1 outbox row in one transaction; a direct `psql` INSERT into users produces 1 trigger event row; relay dead-letters with the existing alerting.
Phase 4: detector library + reconcile cron. Acceptance: every D-audit finding class (missing student_details row, missing enrollment, dept code/uuid mismatch, ignored class_rosters, unassigned-faculty class, hostel gap, RLS-permissive read) has a named detector that upserts a stable issue_key; re-running the scan changes only last_detected_at; direct-insert reproduction (the spec's users/student_details/enrollment example) yields exactly the 3 expected issues.
Phase 5: owner resolver + routing. Acceptance: every open issue has assigned_role + assigned_scope or an ownership-gap issue to sysadmin; routing never writes grants (verified by assertion test that role/permissions tables are untouched by a route call).
Phase 6: issue APIs. Acceptance: per-role visibility matrix (admin/hod/faculty/warden/sysadmin/student) asserted server-side; correction is idempotent + step-up for high-impact; verify flips status only on detector pass; ignore/reject require justification.
Phase 7–8: Admin People & Integrations UI, then role workbenches (scoped reads only).
Phase 9: correction + verification workflow hardening (quorum for bulk dept-normalization, optimistic concurrency tokens).
Phase 10: regression matrix — direct inserts, CSV import, normal APIs, detector failure, relay failure, legacy drift, RLS scope leakage; run the audit's regression-test matrix T1–T10 as the acceptance gate for the D-002/D-022 classes.

============================================================
7. SECURITY & BOUNDARIES (spec §9)
============================================================
- Evidence JSONB stores ids + detector name only; no PII payloads (names, rolls, photos) in `evidence` or `details` beyond what a scoped role already sees in the entity itself.
- Detection permission ≠ correction permission: separate API groups; correction always re-checks the existing authorization chain for the corrected table.
- Step-up/quorum reused, not recreated; bulk corrections (e.g. department normalization) go through the existing approval workflow.
- Optimistic concurrency: `correct` carries `expected_version` (target row updated_at); mismatch → 409 + issue REOPENED event, never silent overwrite.
- Triggers are 1-row, deterministic, no business logic; trigger failure must not block the source write (exception handler inside trigger logs to `integration_change_events` with source='trigger-failed' — bounded).
- Gate Monitor isolation: all new objects live in the `public` schema of the gate_monitor DB under `integrity_*`/`integration_contract_*`/`relationship_configuration` prefixes; nothing touches Gate Monitor tables (`gate_*`, `attendance_records` stays read-only from this system — it CONSUMES its data, never writes).
- Known inherited risk (audit BLOCKED-1): `query()` call sites that omit role GUCs leave RLS policies inert. The integrity layer does NOT mask this — it DETECTS it: a system contract (`system.rls-guc-integrity`, owner=sysadmin, verification=manual+script) that samples GUC-set call sites is out of scope for v1; instead, new integrity APIs all run through the `query(options)` path WITH role context, and a sysadmin dashboard panel surfaces any detector that returned `RLS_CONTEXT_UNVERIFIED` status codes.

============================================================
8. OPEN DECISIONS CARRIED INTO THIS DESIGN (from audit, decided where instructed)
============================================================
- D-009 resolution: `class_rosters` is NOT declared the enrollment source of truth. Per instruction: canonical enrollment = `student_details.class_id → classes.id` (audit D-006's existing FK). `class_rosters` becomes a SECONDARY import/enrollment index whose consistency with the canonical link is itself a contract (`student.enrollment-consistency`, owner admin, severity high) — the 1,451 NULL-section and 19-missing rows surface as issues, not silent drift.
- `class_rosters` vs `class_sections` (your open question): design answer = keep BOTH, different jobs: `class_sections` = formal academic-section identity (regulation/program/semester coded; feeds the formal model: course_offerings/timetable); `class_rosters` = enrollment index over students; `student_details.class_id` = authoritative academic enrollment consumed by faculty/HOD/attendance. The design adds cross-check contracts so disagreement between any two of the three surfaces as a routed issue instead of two divergent rosters (closes D-002 by construction).
- Hostel: remains independent/optional (D-014); contracts `student.hostel-allocation` (conditional, required only when student_type='hosteller') and `warden.hostel-scope` exist; academic enrollment contracts never depend on them.
- D-016 (RLS over-permissive): stays on the separately-authorized security track; integrity layer adds issue contracts that SURFACE who can see what (evidence via policy inspection) but does not rewrite policies in v1.

============================================================
9. EXACT NEW/TOUCHED FILES (implementation reference — NOT yet created)
============================================================
New:
- `database/migrations/2029…NN_integration_governance.sql` (tables + RLS + seed contracts)
- `src/lib/integrity/` → `contracts.ts`, `detectors.ts`, `issue-store.ts`, `owner-resolver.ts`, `reconcile.ts`
- `src/app/api/cron/integrity-reconcile/route.ts`
- `src/app/api/integrity/issues/route.ts` (+`[id]`, `ack`, `correct`, `verify`, `ignore`)
- `src/app/api/integrity/contracts/route.ts`
- `src/app/api/integrity/history/route.ts`
- Admin UI section under `src/app/(admin)/admin/` ("People & Integrations"), plus role-scoped workbench pages
- Worker: handler addition in `worker/jobs/outbox_relay.js` for `integrity.changed`

Touched (minimal):
- `src/lib/kernel/outbox.ts` — add optional `integrationEvents[]` parameter (backward-compatible)
- Triggers: new migration adds 5 narrow triggers (users, student_details, faculty_assignments, class_rosters, classes)

============================================================
ACCEPTANCE GATE (before any code)
============================================================
Approve: (a) table/contract shapes in §2, (b) the D-009/D-022 canonical-enrollment rule in §8, (c) the narrow trigger set in §3, (d) routing≠authorization invariant, (e) the 10-phase order with Phase 6 (server APIs) complete before any UI. Then Phases 2–10 proceed as separately-authorized implementation; this document + the 11 audit docs are committed as the design baseline (nothing else is committed yet — nothing is committed at all yet).

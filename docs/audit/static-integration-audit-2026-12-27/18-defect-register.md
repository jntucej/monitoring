# 18 — Global Defect Register (v1 — pre-WP-INTG; INTG entries appended at integration)

**Method:** global register consolidates per-package findings (IDs preserved for traceability). Orchestrator re-verified every P0 and sample P1s against source before inclusion — corrections are marked `[O]`. **Do not treat a package's severity label as final: the user acceptance rubric is P0 = auth bypass / unauthorized access / destructive integrity risk; P1 = core workflow cannot complete / broken cross-module link / invalid scheduling-identity / role mismatch.**

Status labels per package: VERIFIED_STATIC · PARTIALLY_VERIFIED · FAILED_STATIC · CONFIRMED · BROKEN · BLOCKED · RUNTIME_REQUIRED.

---

## P0 (4 items — all block runtime readiness)

### P0-1 · ATT-01 — Attendance status-vocabulary fragmentation breaks exam eligibility
- **Family:** data-contract / cross-module · **Package:** WP-ATTEND · **Status:** FAILED_STATIC (orchestrator-confirmed)
- **Defect:** `attendance_records.status` is free TEXT with ≥5 write dialects (`present`, `PRESENT`, `present_online/offline/counted`, `IN/OUT`, `late`). The exam-eligibility verdict counts exact `status = 'PRESENT'` (`src/server/policy/attendance-verdict.ts:69`) while the primary faculty take path writes lowercase → students get ~0% present in the verdict while heatmaps say "present".
- **Fix:** single canonical enum + CHECK constraint + migration backfill + all write paths through one normalizer; verdict counts the normalized set.

### P0-2 · GATE-01 — Unguarded movement-record correction + nullified operator scope
- **Family:** security boundary · **Package:** WP-GATE · **Status:** CONFIRMED (orchestrator spot-checked route + `correctScan`)
- **Defect:** `PATCH /api/gate/scan/[id]` has no `requiredRole` (any authenticated user) and passes the scan's own `location_id` as the operator gate id, making `isSameGateOperator` in `src/lib/db.ts:864-870` always true → any user can correct any `movement_logs` row within 1h (occupancy, dedup, pass-consumption integrity).
- **Fix:** `requiredRole: [operator,supervisor,principal,admin,sysadmin]`; resolve claimed gate from `users.location_id` (fresh DB read); block corrections for non-owner roles unless supervisor+.

### P0-3 · SCHED-01 — `src/workers/*.ts` scheduler trio orphaned `[O: scope refined]`
- **Family:** background jobs / cross-module · **Package:** WP-SCHED · **Status:** VERIFIED_STATIC (orchestrator-confirmed: zero importers; absent from package.json scripts)
- **Defect:** `deadline-ticker.ts`, `outbox-relay.ts`, `tpo-dispatch-worker.ts` are imported by **nothing** — the TS workers are dead in the standard deployment. **Refinement `[O]`:** `worker/jobs/deadline_sweep.js` + `confirmation_sla.js` (JS side) exist and touch curfew/SLA concepts, so "the entire curfew/SLA layer is dead" is overstated; open question logged: does `deadline_sweep.js` cover `deadline_watches` semantics, or is it a different sweep?
- **Fix:** register the TS trio in the worker entrypoint (or delete as duplicates after differential analysis), or wire the JS jobs to the watch tables — one owner per concern.

### P0-4 · AUTHZ-01 — Delegation fallback ignores `can_mutate` / approval fields `[O: upgraded from "P0-latent"]`
- **Family:** privilege escalation · **Package:** WP-AUTHZ · **Status:** CONFIRMED (orchestrator-read `authorization.ts:176-182` + `entityAuthorization.ts:59-68` + delegate route)
- **Defect:** route-level gates fall back to `resolveEffectiveRole`, whose query checks only window + `revoked_at` + scope — never `can_mutate`, `requires_approval`, `approved_by`. `admin/roles/delegate` blocks only admin→sysadmin, so an admin can delegate the `admin` role to any user, who then passes every default `["admin","sysadmin"]` route gate (incl. `/api/admin/*`, `/api/sysadmin/*` without in-handler re-checks) for the delegation window. Read-only/approval-pending rows grant full route access.
- **Fix:** resolver reads `can_mutate` and refuses mutation gates when false; require `approved_by IS NOT NULL` (or `requires_approval=false`) before fallback; add a revocation endpoint that sets `revoked_at` (AUTHZ-09 companion); add negative tests (delegated-admin hits a mutation gate → 403).

> **P0-5 · UI-01 (executive inbox crash)** — package labeled P0; **under the user rubric it is P1** (a role feature cannot complete; no security boundary broken). Carried in P1 below with the note.

---

## P1 (19 confirmed items + package-labeled P1s; grouped by disease)

### Schema-drift family (code queries columns/tables the DDL doesn't have) — 6
| ID | Package | Defect (one line) | Status |
|----|---------|-------------------|--------|
| ATT-03 | WP-ATTEND | staff missed-scan SELECT+INSERT use `staff_id/event_type/claimed_time/…` on `attendance_disputes`, whose DDL has `person_id` + 4-value status CHECK — flow statically cannot execute **[O-confirmed]** | FAILED_STATIC |
| GATE-03 | WP-GATE | `device_user_mappings` has no DDL anywhere (zero SQL hits) — whole biometric push path depends on an undocumented table | CONFIRMED |
| F-P1-01 | WP-PASS | `src/lib/visitor-pass.ts` targets `visitor_passes.location_id` + `location_visitor_token_pools`; the 2028-01-20 gates→locations rename migration omits `visitor_passes` (still `gate_id`) **[O-confirmed]** | BROKEN |
| F-P1-02 | WP-PASS | `parent/child-activity` queries `guardian_links.parent_id/child_id` — DDL has `student_id` only **[O-confirmed]** | BROKEN |
| F-P1-06 | WP-PASS | `operator/passes/batch-verify` reads `public.passes.code/expires_at` — table exists (schema.sql:1485) but those **columns** don't **[O-refined]** | BROKEN |
| ATT-08 | WP-ATTEND | `hod/attendance-sessions` queries `attendance_condonations.class_id` + `status='PENDING'` — neither exists; HOD report 500s | FAILED_STATIC |

### Broken workflow state machines — 5
| ID | Package | Defect | Status |
|----|---------|--------|--------|
| ATT-02 | WP-ATTEND | amend writes credit rows as `'PRESENT'` but its own recompute counts `('present','late')` — credit invisible to its own math | FAILED_STATIC |
| ATT-05 | WP-ATTEND | dispute resolution never updates `attendance_records`; no route transitions to `IN_REVIEW`; faculty's own dispute route unreachable by faculty | FAILED_STATIC |
| GATE-06 | WP-GATE | handover accepts body-supplied `from_operator_id` — operator can fabricate a guard's relief | CONFIRMED |
| GATE-04 | WP-GATE | device-replace always 500s (undropped `(gate_id,kind)` unique index) + retired-device heartbeat revival + mappings never re-linked | CONFIRMED |
| F-P1-05 | WP-PASS | student-created `leave_requests` never get `expires_at` (auto-expiry dead); `verify-leave-chain` returns valid after `to_ts` (no overstay check) | GAP |

### Security boundary P1s — 6
| ID | Package | Defect | Status |
|----|---------|--------|--------|
| GATE-02 | WP-GATE | device-push fail-open when secrets unset; non-constant-time compare; client-supplied `location_id` enables cross-gate scan spoofing | CONFIRMED |
| GATE-05 | WP-GATE | `supervisor/coverage-summary` `withAuthorization(handleGet, {})` — any authenticated user reads guard coverage | CONFIRMED |
| AUTHZ-02 | WP-AUTHZ | IDOR: any guardian/professional reads any student's `students/[id]/movements` | OPEN |
| AUTHZ-03 | WP-AUTHZ | publish-or-rollback: user-controlled table name interpolated into SQL + decorative step-up token (quorum bypass) | OPEN |
| AUTHZ-04 | WP-AUTHZ | external MCP: 116 role-prefixed tools skip role-family/scope gates — inert only while registry empty (latent P0 once a client registers) | OPEN |
| AUTHZ-07 | WP-AUTHZ | `guardian/verify` unbound caller + 15-min OTP TTL SELECTed but never enforced | OPEN |

### Role-mismatch / unscoped surfaces — 4
| ID | Package | Defect | Status |
|----|---------|--------|--------|
| ATT-06 | WP-ATTEND | whole-table `attendance_records` GET to faculty; `students/weekly-attendance` unscoped to students; roster GET unscoped | FAILED_STATIC |
| ATT-07 | WP-ATTEND | live-session start/close accepts client-supplied class/faculty (warn-only mismatch); roster PATCH + classes POST lack ownership guard | FAILED_STATIC |
| AUTHZ-05 | WP-AUTHZ | `can_mutate` stored but never enforced (companion to P0-4) | OPEN |
| AUTHZ-06 | WP-AUTHZ | `/api/ops/harness` worker `proof_approval` self-closes own tickets (SoD gap) | OPEN |

### Scheduling P1s (7; SCHED-04 partial-guard note `[O]`)
| ID | Package | Defect | Status |
|----|---------|--------|--------|
| SCHED-02 | WP-SCHED | deadline-ticker SELECTs non-existent `tenant_id/assigned_role` on `deadline_watches`; `watch_type` values no writer produces | VERIFIED |
| SCHED-03 | WP-SCHED | outbox-relay claims non-existent `domain_outbox` columns; writes `status='RETRYING'` violating CHECK; workflow eval stubbed | VERIFIED |
| SCHED-04 | WP-SCHED | shift time-overlap unguarded for extra/cross-shift/`[O: one-active-per-post IS guarded]` via `uq_shift_duty_sessions_one_active_per_post` (partial unique `WHERE ended_at IS NULL`, 20281224000005:78 + FOR UPDATE); unguarded surface = operator slot-assignment overlap + extra-shift overlap | VERIFIED `[O-qualified]` |
| SCHED-05 | WP-SCHED | register-open cron uses process-local clock for period matching (UTC container ⇒ 5.5h off attendance windows) | VERIFIED |
| SCHED-06 | WP-SCHED | attendance writes use UTC date strings vs `CURRENT_DATE` IST rows (yesterday-row overwrite 00:00–05:30 IST) | VERIFIED |
| SCHED-07 | WP-SCHED | gate overnight windows broken by string compare (22:00→06:00 reports CLOSED at 02:00) | VERIFIED |
| SCHED-08 | WP-SCHED | gate scan pass consumption checks no validity window; verify-pass POST uses app clock | VERIFIED |
| SCHED-09 | WP-SCHED | curfew `due_at` computed in UTC (`…T22:00:00Z` = 03:30 IST); duty generator raw-local, no overnight correction | VERIFIED |
| SCHED-10 | WP-SCHED | class-session compares mix naive-IST strings vs UTC-ISO | VERIFIED |

### Frontend P1s (WP-UI; W-xx = package IDs)
| ID | Package | Defect | Status |
|----|---------|--------|--------|
| UI-01 (=W-01) | WP-UI | executive inbox crash — BFF returns `ok()` envelope `{success,data:{…}}`; `useApi` returns full body as `res.data`; component reads `res.data.items` → undefined → render throw (`ExecutiveSmartInbox.tsx:69,121`). **P0 per package, P1 per user rubric** `[O-confirmed]` | FAILED_STATIC |
| UI-02 (W-20) | WP-UI | guardian-consent inbox unwired (404 + dead action) | FAILED_STATIC |
| UI-03 (W-12/13) | WP-UI | HOD freeze-status security UI fail-open | FAILED_STATIC |
| UI-04 (W-08/09/10/11) | WP-UI | 405 ×4: hierarchy GET, visitor-passes/tokens POST, institutional-configuration PUT, profile PUT→PATCH | FAILED_STATIC |
| UI-05 (W-14) | WP-UI | sysadmin autonomous-monitoring 404 ×5 refs | FAILED_STATIC |
| UI-06 (W-06) | WP-UI | student emergency-ping always "failed" (envelope) | FAILED_STATIC |
| UI-07 (W-07) | WP-UI | attendance-hierarchy double-envelope → empty page | FAILED_STATIC |
| UI-08 (W-23) | WP-UI | weekly-attendance `daily_records` vs `dailyRecords` field mismatch → TypeError | FAILED_STATIC |
| UI-09 (W-25/26) | WP-UI | sysadmin attendance infinite fetch loop → 429 storm | FAILED_STATIC |
| UI-09b (W-29) | WP-UI | `my-passes` page gate `if(!res.ok \|\| !data.ok)` against `ok()` body (no top-level `ok`) → always "Failed to load passes" | FAILED_STATIC |
| UI-15b (W-30) | WP-UI | ExtendPassModal POSTs to non-existent `/api/permissions/[id]/extend` (real siblings: amend/forward/escalate) | FAILED_STATIC |

---

## P2 / P3 (by reference — details in package reports)

- WP-ATTEND §3 (9 items): bulk-import integrity, admin POST unvalidated status, UTC-vs-IST dedupe skew, `attendance_daily` rollup blind spots, misnamed bulk-import writing `movement_logs`, worker self-erase DELETE, schema.sql drift, role mismatches.
- WP-GATE §3 (8 items): replay-window limits, unguarded-tier `gates/schedule/current`, parent/guardian access to scan PII, handover-from-null, ghost operator UUID, fail-open supervisor gate-live scoping, schema.sql gaps.
- WP-PASS §3 (P2 set): `gate/verify-pass` open to all authenticated roles (roll probing + nonce-drain DoS), 2-seg token replay, legacy `location_passes` unlimited re-entry, `visitor-passes/validate` roleless + PII leak, pass creation un-audited.
- WP-SCHED §4 (compact set): 10 time-convention violation sites beyond the P1s above.
- WP-AUTHZ §4 (P2 set): `principal/contents/upload` missing inline CSRF (1 of ~133 bare-`withAuthorization` files), error-leakage samples, rate-limit gaps.
- WP-UI §4 (P3 set): role-gate asymmetries (exec-inbox API allows admin/sysadmin but UI hides; `/warden` redirect; AuthGuard path-inference miss), 667 unresolvable dynamic URLs NOT_INSPECTED.

## Cross-package relations (integration notes for the register v2)

1. **Delegation family:** P0-4 (AUTHZ-01) + AUTHZ-05 (can_mutate) + AUTHZ-09 (no revocation) = one systemic defect cluster; GATE-06's handover fabrication interacts with operator gate scoping.
2. **Envelope family:** UI-01/06/07/08/09b + ATT-06/07 response-shape leaks — same `ok()`/useApi one-level-off disease; WP-UI's "systemic" claim is confirmed-in-enumerated-consumers only (blanket scope = RUNTIME_REQUIRED).
3. **Schema-drift family:** ATT-03, ATT-08, GATE-03, F-P1-01/02/06 — one migration chain (gates→locations rename + disputes repurposing + passes cleanup) skipped its consumers; candidate batch fix: a single "consumer-contract reconciliation" migration + code updates.
4. **Jobs family:** SCHED-01/02/03 (+ INTG pending: never-consumed `TimetablePublished` outbox event) — dead TS workers + broken JS twins.
5. **Time family:** SCHED-05/06/07/09/10 — no single clock convention; DB `TimeZone` unpinned in repo (RUNTIME_REQUIRED).

## WP-INTG entries (package 7/7 in; P0s orchestrator-confirmed)

### P0
| ID | Defect (one line) | Status |
|----|-------------------|--------|
| INTG-01 | scoped notification bus emits `recipient_type='person'` — CHECK (schema.sql:244) allows only user/role/department/all/parent; insert error swallowed (`notification-service.ts:379-382` returns in-memory success) → **all 34 scoped-publish sites silently drop DB row AND channel delivery while reporting success** [O-confirmed] | PARTIALLY_VERIFIED |
| INTG-02 | `deadline_watches` contract split across 3 writers: orchestrator inserts non-existent `tenant_id/assigned_role/'LATE_CHECKIN'`; silence-ticker SELECTs them behind `.catch(()=>[])` → **late-check-in/curfew escalation dead end-to-end**; only the kernel outbox path is correct but nothing feeds it LATE_CHECKIN [O-confirmed] | VERIFIED_STATIC |

### P1
| ID | Defect (one line) | Status |
|----|-------------------|--------|
| INTG-03 | 11 source files still `.from('gates')` after the 20280120 gates→locations rename, no compat view — supervisor occupancy matrix, gate stream, health, backup break on a migrated DB | VERIFIED |
| INTG-04/09 | `permissions`, `guardian_relations`, `student_guardians`, `location_devices`, `timetable_slots`, `duty_roster`, `system_config` have **no tracked DDL anywhere** but back core gate/family routes | VERIFIED |
| INTG-05 | 18 `/api/cron/*` routes registered by no scheduler (incl. silence-ticker, face-time-reconcile, dispatch-notifications); outbox DEAD_LETTER alert insert omits NOT-NULL `recipient_id` → DLQ ops alerts never land | VERIFIED |
| INTG-06 | `src/workers/outbox-relay.ts` is an orphaned, contract-broken duplicate of live `worker/jobs/outbox_relay.js` (references `tenant_id`/`RETRYING` that don't exist) — **resolves the SCHED-01 open question: the JS twin is live, the TS one is dead** | VERIFIED |
| INTG-08 | `admin/timetable-slots` (classroom allocation) is an orphan producer — zero consumers; live timetable UIs run on `class_periods`/`course_enrollments` | VERIFIED |

### P2 (by reference — wp-crossmodule-db-jobs.md §4 compact)
`domain_outbox` defined 3 incompatible ways (replay-order picks the 0056 shape); non-transactional `shift_auto_close`; duplicate delegation + audit stores; json-logic no-op in the JS outbox relay.

### Closed relations (update to §cross-package-relations above)
- **Jobs family closed:** SCHED-01/02/03 + INTG-05/06 = one systemic picture: live JS job set in `worker/jobs/*` (index.mjs) vs dead TS trio in `src/workers/*` with broken contracts; 18 unregistered cron routes.
- **E11/E26/E31b VERIFIED-broken** edges: classroom allocation (orphan producer), notifications bus (P0), watch seeding (P0).
- **Schema-drift family grows:** INTG-03 (`gates` vs `locations`) + INTG-04/09 (7 untracked-DDL tables) join ATT-03/08, GATE-03, F-P1-01/02/06 → Wave 2 of the repair plan now has 3 tracks: (a) rename completion, (b) missing-DDL batch migration, (c) orphan-producer decisions.

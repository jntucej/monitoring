# 20 — Final Readiness Assessment (v2 — all 7 packages integrated)

**Question answered here (per audit mandate):** *Based on the actual source code, is this entire application structurally and logically integrated, and exactly what must be corrected before the first live test?*

## 1. Per-module scoring (10 dimensions)

Dimensions (0–2): **A**rchitecture completeness · **F**rontend wiring · **AP**I wiring · **B**usiness-logic completeness · **D**B contract consistency · **R**ole/permission correctness · **S**cheduling correctness · **X** cross-module integration · **FH** failure handling · **SEC** security implementation. Total = /20.
Scores below reflect the 6 completed packages + orchestrator spot-checks; `—` = awaiting WP-INTG.

| Module | A | F | AP | B | D | R | S | X | FH | SEC | Total | P0 | P1 | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Attendance (admin/faculty/staff/student) | 2 | 2 | 2 | 1 | 1 | 1 | 1 | 0 | 1 | 2 | 13 | 1 | 7 | NOT READY |
| Gate/path + devices | 2 | 2 | 2 | 1 | 1 | 0 | 1 | 1 | 1 | 1 | 12 | 1 | 5 | NOT READY |
| Security shifts + supervisor views | 2 | 2 | 2 | 1 | 2 | 2 | 1 | 1 | 1 | 1 | 15 | 0 | 3 | PARTIAL |
| Passes / QR / visitor-passes | 2 | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 1 | 1 | 10 | 0 | 6 | NOT READY |
| Guardian / parent | 2 | 2 | 2 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 11 | 0 | 3 | NOT READY |
| Scheduling & time (cross-cutting) | 1 | 2 | 2 | 1 | 2 | 2 | 0 | 1 | 1 | 2 | 14 | 1 | 8 | NOT READY |
| Roles / authorization core | 2 | 2 | 2 | 2 | 2 | 0 | 2 | 2 | 2 | 0 | 16 | 1 | 4 | NOT READY (P0) |
| Cross-module events/jobs/DB | 2 | 2 | 2 | 1 | 0 | 2 | 1 | 0 | 1 | 2 | 13 | 2 | 5 | NOT READY |
| **Overall (app-level)** | | | | | | | | | | | | **6 P0** | **~29 P1** | **NOT READY** |

Scoring rationale notes (kept short; evidence in register):
- **R/SEC 0 on roles core** = the 4 P0s include AUTHZ-01; the enforcement *architecture* (withAuthorization/api-chain/mutation-guard) scores 2, but the delegation-fallback semantics and 2 IDORs drive the low.
- **D 0 on passes** = 3 of 6 P1s are DDL drift (verified against migrations).
- **S 0 on scheduling** = no pinned timezone + broken overnight boundaries + dead TS workers.
- **X 0 on cross-module** = 3 verified-broken edges (E11 classroom allocation orphan, E26 notification bus P0, E31b watch seeding P0) + 7 untracked-DDL tables; D 0 = `domain_outbox` defined 3 incompatible ways (replay picks 0056).

## 2.5 P0 roll (final, 6)

`ATT-01 · GATE-01 · SCHED-01* · AUTHZ-01 · INTG-01 · INTG-02` — where SCHED-01 as originally filed is **resolved by INTG-06**: the TS trio `src/workers/*` is dead, `worker/jobs/*` is the live set, and the broken TS duplicates (outbox-relay, deadline-ticker contracts) simply never ran. Repaired scope = *delete-or-register the TS trio + register the 18 unregistered cron routes (INTG-05)*, not "the whole layer is dead" (curfew/SLA via JS `deadline_sweep.js`/`confirmation_sla.js` does run).

## 2. Verified features (static)

Route-guard architecture (TIER map + delegation fallback as designed for *approved* rows), kiosk scan path (dedup, occupancy, pass consumption, per-operator rate limit, CSRF), SSE gate stream (role-gated, fail-closed), face-verify 503 + audit on denial, thumbprint bcrypt w/o gate-side write path, changeset ownership (IDOR fix holds), VP exclusion from principal-only ops, ops/harness per-mutation gate + 403/audit, external MCP deny-by-default + 401 fail-closed, academic-status/pending + academic read families, cron secret-gating, global edge CSRF middleware, family shell (correct envelope — regression control TC-UI-17).

## 3. What MUST be corrected before the first live test (recommended repair order)

**Wave 1 — P0s (all six; any one blocks readiness — ordered by cost):**
1. **INTG-01 (one-line + test):** map `'person'→'user'` in `bus.ts` `resolveScopeMembers`; regression test asserting a persisted row for a class-scope publish + `delivered == inserted`.
2. **GATE-01:** `requiredRole` on `PATCH /api/gate/scan/[id]` + resolve operator gate from `users.location_id` in `correctScan`. *(~2 files + tests)*
3. **AUTHZ-01/05/09 cluster:** resolver reads `can_mutate` (mutating gates only) + requires approval unless auto-approved; add revocation endpoint; negative tests.
4. **ATT-01:** canonical status enum + CHECK + migration backfill + one write normalizer; verdict counts the normalized set. *(migration + ~4 files + tests)*
5. **INTG-02:** choose ONE `deadline_watches` contract — migration extending 0056 (nullable `tenant_id`, `assigned_role`, +`LATE_CHECKIN` in CHECK) **or** rewrite `autonomous-orchestrator.js`/`silence-ticker.ts` to the live 0056 shape; either way remove the `.catch(()=>[])` swallow (log + alert).
6. **SCHED-01/02/03 (as resolved by INTG-06):** delete the dead broken TS trio `src/workers/*` (or register them if their semantics exceed the JS twins — differential first); register the 18 unregistered `/api/cron/*` routes; fix the DLQ alert's missing `recipient_id` (INTG-05).

**Wave 2 — schema-drift batch (one coordinated migration + code updates; 4 tracks):**
7. **Track A — rename completion (INTG-03 + F-P1-01):** 11 stale `.from('gates')` consumers → `locations` (or a compat view); finish the `visitor_passes`/`location_visitor_token_pools` rename.
8. **Track B — missing DDL batch migration (INTG-04/09 + GATE-03):** create the 7 untracked tables (`permissions`, `guardian_relations`, `student_guardians`, `location_devices`, `timetable_slots`, `duty_roster`, `system_config`) + `device_user_mappings` with owners, RLS, and backfill.
9. **Track C — consumer column fixes:** `guardian_links` (F-P1-02), `public.passes.code/expires_at` (F-P1-06), `attendance_disputes` staff repurpose (ATT-03), `hod/attendance-sessions` subquery (ATT-08).
10. **Track D — orphan-producer decisions (INTG-08):** delete or wire `admin/timetable-slots` (live UIs run on `class_periods`/`course_enrollments`); delete `silence-ticker.ts` if the kernel outbox replaces it.

**Wave 3 — envelope + frontend wave:**
11. `useApi` decision: unwrap `ok()` at the client (one fix, ripples — needs the enumerated-consumers re-check) vs per-consumer surgical fixes; then UI-01/06/07/08/09/09b close mechanically.
12. Dead-action wave: 405×4 + 404×5 (export the method or remove the button; 404 routes = create the handler or drop the UI).

**Wave 4 — state machines + time:**
13. Dispute→record resolution hop (ATT-05); register-lock enforcement (ATT-04); amend self-consistency (ATT-02); handover ownership (GATE-06); device-replace index + re-link (GATE-04); leave `expires_at` + overstay check (F-P1-05); guard the 7 scheduling time-boundary sites (SCHED-05/06/07/08/09/10 + overlap guards SCHED-04).

**Wave 5 — security P1s:** IDOR `students/[id]/movements` (AUTHZ-02), publish-or-rollback table interpolation + real step-up (AUTHZ-03), MCP tool-family gating before any client registers (AUTHZ-04), guardian OTP binding/TTL (AUTHZ-07), device-push fail-closed secret + serial↔gate binding (GATE-02), coverage-summary role (GATE-05).

**Wave 0 prerequisite (before any of the above touches a live environment):** pin DB `TimeZone` (RUNTIME backlog item SCHED-1) and confirm `device_user_mappings`/drifted tables on the live schema (`information_schema` reads, read-only).

## 4. Runtime-verification gate (acceptance rule)

Ready ⇔ Waves 1–5 closed with tests **and** the 135-case catalog + runtime backlog executed in the authorized test environment with zero unresolved P0 / critical P1. Until then: **NOT READY.**

## 5. Final verdict

**NOT READY for first live test — 6 P0s + ~29 P1s open.** The application's security *architecture* is sound (guard layering, fail-closed biometrics, IDOR fixes holding), but six source-proven defects block the runtime phase: 2 silent security-boundary breaks (AUTHZ-01 delegation escalation, GATE-01 unguarded movement-log rewrite), 2 silent data-integrity breaks (ATT-01 exam-eligibility dialect, INTG-02 dead escalation chain), 1 silent notification black-hole (INTG-01 — every scoped publish is dropped on the DB while reporting success), and 1 dead-scheduler situation (INTG-05/06). The cheapest P0 (INTG-01) is a one-line fix + regression test; the most invasive (ATT-01) needs a migration + backfill. Repair order: §3 Waves 1→5, with the Wave-0 prerequisite (pin DB timezone, read-only `information_schema` confirmation of drifted tables) first.

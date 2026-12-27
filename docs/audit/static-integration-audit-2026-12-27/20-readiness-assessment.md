# 20 — Final Readiness Assessment (v1 — INTG cells pending)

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
| Cross-module events/jobs/DB | — | — | — | — | — | — | — | — | — | — | — | — | — | PENDING INTG |
| **Overall (app-level)** | | | | | | | | | | | | **4 P0** | **~24 P1** | **NOT READY** |

Scoring rationale notes (kept short; evidence in register):
- **R/SEC 0 on roles core** = the 4 P0s include AUTHZ-01; the enforcement *architecture* (withAuthorization/api-chain/mutation-guard) scores 2, but the delegation-fallback semantics and 2 IDORs drive the low.
- **D 0 on passes** = 3 of 6 P1s are DDL drift (verified against migrations).
- **S 0 on scheduling** = no pinned timezone + broken overnight boundaries + dead TS workers.

## 2. Verified features (static)

Route-guard architecture (TIER map + delegation fallback as designed for *approved* rows), kiosk scan path (dedup, occupancy, pass consumption, per-operator rate limit, CSRF), SSE gate stream (role-gated, fail-closed), face-verify 503 + audit on denial, thumbprint bcrypt w/o gate-side write path, changeset ownership (IDOR fix holds), VP exclusion from principal-only ops, ops/harness per-mutation gate + 403/audit, external MCP deny-by-default + 401 fail-closed, academic-status/pending + academic read families, cron secret-gating, global edge CSRF middleware, family shell (correct envelope — regression control TC-UI-17).

## 3. What MUST be corrected before the first live test (recommended repair order)

**Wave 1 — P0s (all four; any one blocks readiness):**
1. **AUTHZ-01/05/09 cluster:** resolver reads `can_mutate` (mutating gates only) + requires approval unless auto-approved; add revocation endpoint; negative tests. *(security, ~2 files + tests)*
2. **GATE-01:** `requiredRole` on `PATCH /api/gate/scan/[id]` + resolve operator gate from `users.location_id` in `correctScan`. *(~2 files + tests)*
3. **ATT-01:** canonical status enum + CHECK + migration backfill + one write normalizer; verdict counts normalized set. *(migration + ~4 files + tests)*
4. **SCHED-01/02/03:** decide single owner for deadline/outbox/TPO scheduling; register the TS trio in the worker entrypoint **or** delete as duplicates of `worker/jobs/*` after differential analysis; fix the two dead twins' column/enum references. *(worker wiring + 2–3 files)*

**Wave 2 — schema-drift batch (one coordinated migration + code updates):**
5. `visitor_passes`/`location_visitor_token_pools` location rename completion (F-P1-01).
6. `guardian_links` consumer column fix — code side (`parent/child-activity` → `student_id`-based query) (F-P1-02).
7. `public.passes.code/expires_at` — add columns or repoint `batch-verify` (F-P1-06).
8. `attendance_disputes` repurpose for staff missed-scan — new table or column migration (ATT-03); fix `hod/attendance-sessions` subquery (ATT-08); add missing DDL for `device_user_mappings` (GATE-03).

**Wave 3 — envelope + frontend wave:**
9. `useApi` decision: unwrap `ok()` at the client (one fix, ripples — needs the enumerated-consumers re-check) vs per-consumer surgical fixes; then UI-01/06/07/08/09/09b close mechanically.
10. Dead-action wave: 405×4 + 404×5 (export the method or remove the button; 404 routes = create the handler or drop the UI).

**Wave 4 — state machines + time:**
11. Dispute→record resolution hop (ATT-05); register-lock enforcement (ATT-04); amend self-consistency (ATT-02); handover ownership (GATE-06); device-replace index + re-link (GATE-04); leave `expires_at` + overstay check (F-P1-05); guard the 7 scheduling time-boundary sites (SCHED-05/06/07/08/09/10 + overlap guards SCHED-04).

**Wave 5 — security P1s:** IDOR `students/[id]/movements` (AUTHZ-02), publish-or-rollback table interpolation + real step-up (AUTHZ-03), MCP tool-family gating before any client registers (AUTHZ-04), guardian OTP binding/TTL (AUTHZ-07), device-push fail-closed secret + serial↔gate binding (GATE-02), coverage-summary role (GATE-05).

**Wave 0 prerequisite (before any of the above touches a live environment):** pin DB `TimeZone` (RUNTIME backlog item SCHED-1) and confirm `device_user_mappings`/drifted tables on the live schema (`information_schema` reads, read-only).

## 4. Runtime-verification gate (acceptance rule)

Ready ⇔ Waves 1–5 closed with tests **and** the 117+ catalog cases + runtime backlog executed in the authorized test environment with zero unresolved P0 / critical P1. Until then: **NOT READY.**

## 5. Pending
- WP-INTG results → fill the "Cross-module events/jobs/DB" row, confirm/correct §3 Wave 1 item 4 and Wave 2 items, then this file finalizes to v2 with the overall verdict.

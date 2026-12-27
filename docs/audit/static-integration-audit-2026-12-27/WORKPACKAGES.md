# Static Full-Stack Integration Audit — Work Package Tracker

**Date:** 2026-12-27 · **Branch:** main · **Mode:** NO-START / NO-RUNTIME / NO-MUTATION (source-code, contract, dependency, and functional-logic audit only).
**Central question:** *If this application started right now, would every implemented feature, role, API, DB relationship, schedule, permission, and cross-module workflow work together as intended?*

## Hard rules (all packages)
- No application/dev-server/Docker/PostgreSQL/Redis/worker startup. No mutations, migrations, seeds. No application source edits. No live browser automation.
- Permitted: file reads, grep/find, `git log/show/diff` (read-only), mock-only test execution where demonstrably side-effect-free, static type checks.
- Evidence: every finding carries file:line. No invented endpoints or behavior — derive from source.
- Severity: P0 critical (authz bypass, broken security boundary, destructive integrity risk) · P1 high (core workflow cannot complete, role mismatch, broken cross-module link, invalid scheduling/identity) · P2 medium · P3 low.
- Status: VERIFIED_STATIC · PARTIALLY_VERIFIED · FAILED_STATIC · BLOCKED · NOT_INSPECTED · RUNTIME_REQUIRED.

## Packages

| WP | Scope | Findings file | Owner | Status |
|----|-------|---------------|-------|--------|
| WP-ATTEND | Attendance complete (admin/faculty/staff/student + marks coupling + disputes/condonation) | wp-attendance.md | subagent @ `omniroute/agnes/agnes-2.5-flash` | **COMPLETE** — 1×P0 (ATT-01 status-vocabulary fragmentation: verdict counts exact `'PRESENT'`, primary take path writes lowercase → exam eligibility breaks), 8×P1 (amend self-invisible credit; missed-scan writes to non-existent columns — **orchestrator-confirmed**; register locks read-only/never enforced; dispute resolution never updates records; 3 unscoped data leaks; HOD session report queries missing columns), 9×P2/P3 |
| WP-GATE | Gate/path systems + security shifts + supervisor gate views + devices | wp-gate-security.md | subagent @ `omniroute/agnes/agnes-2.5-flash` | **COMPLETE** — 178-line report; 1×P0 (GATE-01 unguarded scan-correction + nullified operator scope), 5×P1 (device-push fail-open/scope-spoof, `device_user_mappings` no DDL, broken device-replace, coverage-summary empty authz, handover identity fabrication), 8×P2/P3; both master chains traced hop-by-hop; kiosk path + SSE + face/thumbprint boundaries recorded positive |
| WP-PASS | Passes, tokens, QR, visitor-passes, guardian/parent links | wp-passes-qr-guardian.md | subagent @ `omniroute/agnes/agnes-2.5-flash` | IN PROGRESS |
| WP-SCHED | Scheduling & time: academic, attendance windows, gate duty/security shifts, leave/visitor windows, timezone correctness | wp-scheduling-time.md | subagent @ `omniroute/agnes/agnes-2.5-flash` | **COMPLETE** — 1×P0 (SCHED-01 `src/workers/*` orphaned), 6×P1 incl. overnight-boundary breaks (gate-schedule string compare, UTC curfew `due_at`, duty `ends_at<starts_at`) + unguarded shift overlaps; **orchestrator nuance (apply in defect register):** (a) SCHED-01 overstated — `worker/jobs/deadline_sweep.js` + `confirmation_sla.js` exist and hit curfew/SLA concepts; the orphaned artifact is specifically the *TS* `src/workers/*` trio (also absent from package.json scripts) — open question: deadline_sweep.js coverage vs deadline-ticker.ts; (b) SCHED-04 partially guarded — `uq_shift_duty_sessions_one_active_per_post` (partial unique `WHERE ended_at IS NULL`, 20281224000005:78) + FOR UPDATE backstop covers duty-session double-posting; unguarded surface narrows to operator slot-assignment overlap + extra-shift overlap |
| WP-AUTHZ | Role-permission matrix + multi-user workflows + static security consistency + read-only external boundary | wp-roles-security.md | subagent @ `omniroute/agnes/agnes-2.5-flash` | IN PROGRESS |
| WP-INTG | Cross-module dependency graph + events/notifications/jobs + DB migration/model integrity | wp-crossmodule-db-jobs.md | subagent @ `omniroute/agnes/agnes-2.5-flash` | IN PROGRESS — **retry #1** (first attempt died on provider streaming error before writing; session `ses_d497be6e9ffe9GaQpiCVJz7AAV`) |
| WP-UI | Frontend↔backend wiring + frontend route/nav/role consistency + dead actions | wp-frontend-wiring.md | subagent @ `omniroute/agnes/agnes-2.5-flash` | IN PROGRESS |

Note: first dispatch (agnes-3.0-flash) was cancelled by user request; re-dispatched 2026-12-27 on `omniroute/agnes/agnes-2.5-flash` per user instruction.

## Integration layer (orchestrator, after packages complete)
- 00-executive-summary.md · master map (repo-derived Mermaid) · consolidated defect register · theoretical test catalogue · runtime-verification backlog · final readiness assessment · deliverable index mapping the 21 required deliverables to files.

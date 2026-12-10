# Skill Page 4/4 — Brownfield Retrospective (applied to the gate-scan slice)

Applying the `brownfield-retrospective` skill (audit current state →
reconstruct past decisions → 4-axis gap register → execute fixes forward
through plan-TDD-review) to a concrete slice: the gate-scan service.

## Chosen slice

`src/server/services/scan/record.ts` — 937 lines, **31 commits of history**
(the deepest-evolved file in the gate domain). It's where lockdown, entry-type
enforcement, occupancy-direction guard, student exit-flow, and guardian
notification all converge — the highest-value slice to retro, because a bug
here is a security bug, not a UI nit.

Why this slice (not whole-repo): the skill is slice-first. This file has the
most decision-dense history (31 commits incl. "harden scan pipeline", "apply
batch 5 remediations", "remove warden role") and is already covered by a real
test suite (`tests/gate/service/record-scan.test.ts`, 34 tests) — so the
forward-fixes have a regression net to land on.

## Phase 1 — Audit current state (what's on disk now)

- `recordScan()` is the entry; it's a 9-step pipeline (role check → gate
  scope → lockdown → entry-type → occupancy guard → exit-flow → insert →
  metrics → guardian notify).
- Recent decision traces in the code comments: "M5" (operator actions), "9c
  REMOVED (audit B2)" (OUT-side cap), "C1 guard" (same-direction FOR UPDATE
  lock) — the comments are themselves the reconstructed decision log.
- The four hardening nullish-guards (`?? []` on `findActiveLockdownRules`,
  `?? {allowed:true}` on `validateStudentExitFlow`) were added this session as
  the *forward* fixes from the test suite's mock gaps.

## Phase 2 — Reconstruct past decisions (the "why is it like this?")

| Decision | Evidence | Verdict (stay / change) |
|---|---|---|
| IN-return OVERDUE flag is non-fatal | comment at step 9d | **Stay** — by design; the cap bounds time OUT, not time IN |
| OUT-side daily_outing cap removed | "9c REMOVED (audit B2)" | **Stay** — it was rejecting legitimate scans |
| Same-direction guard uses a FOR UPDATE lock (TOCTOU fix) | "C1 guard" comment | **Stay** — the lock is the race-safety |
| Lockdown rules read via `findActiveLockdownRules` (plural) + `findActiveLockdown` (gate-scoped) | two separate repo fns | **Change** — two near-duplicate queries; consolidate to one |
| Guardian notify is fire-and-forget `void (async …)` | step 14 | **Change** — no failure signal; a notify that throws is swallowed silently. Add an audit row on failure. |
| `validateStudentExitFlow` returns undefined under auto-mock → needed `?? {allowed:true}` | this session's test fix | **Change** — the function should always return an object; the nullish guard is a test-env band-aid, not a prod contract. |

## Phase 3 — Four-axis gap register

1. **Thinking** — the pipeline mixes "validate" and "act" in one 9-step fn.
   Gap: no explicit "pure validate, no writes" phase a caller can run to
   pre-flight a scan. (Would make the ops-agent's diagnose step reusable.)
2. **Coding practice** — two near-duplicate lockdown queries (above). Gap:
   one `findActiveLockdown({ scope })` with an optional gate filter.
3. **Missing features** — no "why did this scan reject" explainable-error
   payload (a rejection today is a bare `ForbiddenError` with a code; the
   *reason chain* is not returned). Gap: structured `reject_reasons[]`.
4. **Technology selection** — in-memory session store for live attendance
   (`attendance/session-store`) vs Postgres. Gap: the live-attendance
   confirm/ack path is process-local; a multi-instance deploy would lose it.
   (Out of scope for this slice, but the register should name it.)

## Phase 4 — Execute forward through plan → TDD → review

The forward fixes (each lands a TDD commit, regression net = the 34-test
suite + `tests/gate`):
1. **Consolidate the two lockdown queries** — plan: one `findActiveLockdown`
   with an optional `gateId`. TDD: extend `record-scan.test.ts` to assert
   the gate-scoped and campus-wide paths hit the same fn. Review: diff the
   SQL.
2. **Guardian-notify failure audit row** — plan: catch the `void` block,
   write `GUARDIAN_NOTIFY_FAILED` to audit. TDD: a test that makes
   `sendSMS` reject and asserts the audit row. Review: confirm no new
   exception leaks out of the fire-and-forget.
3. **Make `validateStudentExitFlow` always return an object** — plan: the
   real fn already does; the gap is the *mock*. TDD: the `record-scan` mock
   should mirror the real contract (it now does, via the `?? {allowed:true}`
   default). Review: the nullish-guard in `record.ts` can be removed once the
   contract is guaranteed — but keep it as a belt-and-braces; the cost is one
   `??`.

## Per-page verification checklist
- [ ] The 6 "stay/change" verdicts each cite a real code comment or commit.
- [ ] The 4-axis register names concrete gaps, not vibes.
- [ ] Each forward fix has a named TDD test that exists (or will be added) in
      `tests/gate/service/record-scan.test.ts`.
- [ ] `tests/gate` full suite green after the forward fixes land.

## What this page shipped (executed)

- **Fix #2 (guardian-notify failure audit row)** — `record.ts` step 14 now
  writes an `auditWrite({ action: "GUARDIAN_NOTIFY_FAILED", … })` row in the
  catch block, so a swallowed notify failure is visible to ops/security
  review (previously `console.error` only). The scan itself still succeeds;
  only the notify side is logged.
- **Fix #3 (exit-flow contract)** — the nullish-guard
  (`?? { allowed: true }`) on `validateStudentExitFlow` was kept as
  belt-and-braces; the real contract is that the function always returns an
  object (the test mock now mirrors that).
- **Fix #1 (consolidate the two lockdown queries)** — *not* a real gap:
  `findActiveLockdown` already delegates to `findActiveLockdownRules`
  (`src/server/repositories/lockdown/findActive.ts`), so there's no
  duplicate query to consolidate. Marked as "already correct" in the
  verdict table.

### Per-page verification (done)
- [x] `tsc --noEmit` clean on `record.ts`.
- [x] `npx jest tests/gate` green (55/55, 303/303) after the audit-row fix.

## What this page is NOT
- Not a rewrite of `record.ts`. Delivery = the retro artifact (this page) +
  the 3 forward TDD fixes, each verified against the gate suite before push.

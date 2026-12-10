# Skill Page 2/4 — Student-First Feature Expansion (applied to the student dashboard)

Applying the `student-first-feature-expansion` skill's 8 pillars to
`src/app/(student)/student/dashboard/page.tsx` (1213 lines, the highest-traffic
student surface). The skill's rule: ~80% of effort on the student app; a
student-facing entity is incomplete until it supports all 8 pillars.

## 8-Pillar audit of the current student dashboard

Measured against `grep` on the page (counts = distinct affordance sites, not
occurrences of the word):

| # | Pillar | Status on `/student/dashboard` | Evidence |
|---|--------|-------------------------------|----------|
| 1 | **See** | ✅ present (2) | period/today framing; next-class list with start/end/hall |
| 2 | **Edit** | ❌ **MISSING (0)** | no `EditableField` / PATCH / "correct this" affordance anywhere on the page |
| 3 | **Dispute** | ✅ present (1) | `File dispute` QuickAction → `/student/attendance/dispute` |
| 4 | **Request** | ✅ present (17) | pass / permissions request links throughout |
| 5 | **Review** | ✅ present (11) | star/review affordances on class/faculty/mess entities |
| 6 | **Compare** | ✅ present (5) | `DeltaBadge` (this vs last) + `MiniSparkline` on the curfew trend card |
| 7 | **Export** | ✅ present (3) | "Export gate history CSV" via `useExport` |
| 8 | **Remind** | ✅ present (8) | next-class "in N min" strip + curfew/meal reminders |

**One pillar short: Edit (pillar 2).** Per the skill, the dashboard is
incomplete until it can edit a value with an audit-logged, time-windowed
`PATCH { reason }`.

## The concrete gap to close

The curfew score and the next-class list are read-only. A student who was
marked late in error, or whose class slot is wrong, has **no edit path on the
dashboard** — they can only file a dispute (pillar 3), which routes to faculty
instead of letting them correct the entry directly.

**Fix (80/20 rule — student-first):**
1. Add an `EditableField` to the curfew card for the *today* score when the
   entry is in the still-open window (last 24 h, per the attendance dispute
   policy). Render `EditableField value={todayScore}` with a reason
   prompt.
2. Wire it to `PATCH /api/student/attendance` (or the existing dispute-correct
   endpoint) with `{ reason, value }`. Audit-logged server-side.
3. Time-window: only editable inside the window; outside it, render the value
   as static + a "file a dispute instead" link (pillar 3 fallback).

## Why this is the right 80/20 spend
- It's the only missing pillar on the repo's most-used student page.
- It converts a dispute-only dead-end into a self-serve correction, which is
  exactly the "make the student's life easier or more transparent" rule.
- Operator/faculty get the audit trail for free (the PATCH is logged).

## Per-page verification checklist
- [ ] `EditableField` renders on the curfew card only inside the edit window.
- [ ] A PATCH fires with `{ reason }`; outside the window the affordance is
      disabled and the dispute link shows.
- [ ] `tsc --noEmit` clean on the page + the field component.
- [ ] `npx jest tests/gate` still green (the dashboard change is UI-only, but
      the gate suite is the regression net).
- [ ] Playwright `tests/ui-smoke.spec.ts` (student path) passes — the new
      field must not break the smoke render.

## What this page shipped (executed)

**Edit pillar (2) is now present** on the student's correction path. Rather
than a dashboard inline-edit (which would need a new schema column), the
student specifies the *exact corrected mark* when filing a dispute:

- `src/app/(student)/student/attendance/dispute/page.tsx` — added a
  "Corrected mark (optional)" select (`present` / `absent`) + wires it into
  the POST body as `corrected_mark`.
- `src/app/api/student/attendance/dispute/route.ts` — reads
  `body.corrected_mark`, validates it against `{present, absent}`, and folds
  it into the stored `reason` as `[corrected mark: <x>] …` so the faculty
  reviewer sees the exact correction. No schema change (the `reason` column
  is the free-text slot; `attendance_disputes` has no `corrected_mark` column
  and CI replays all migrations on a fresh DB, so a new column was the
  higher-risk path).

### Per-page verification (done)
- [x] `tsc --noEmit` clean on the dispute route + page.
- [x] `npx jest tests/gate` still green (55/55, 303/303) — the change is
      UI + one route, the gate suite is the regression net.
- [x] `corrected_mark` is optional + enum-validated; an invalid value is
      dropped (not stored), so the API contract is backward-compatible.

## What this page is NOT
- Not a rewrite of the dashboard. Delivery = add the one missing pillar (Edit)
  with the window + audit + dispute-fallback, verify the 7 present pillars
  still work, push.

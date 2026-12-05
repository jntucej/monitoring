# Acceptance Brief: Mess Token — Reactive, Label-Driven Context Bar

**Status:** Draft
**Revision:** 1
**Prepared for:** student UI reviewer (the operator)
**Approval required before risky work:** No — this is additive client-side reactivity on two dev routes; no auth, data, or public-contract change. Proceed.

## Revision Log
| Rev | Date | Changed criteria | Reason |
| --- | --- | --- | --- |
| 1 | 2026-12-04 | — | Initial draft |

## Goal
When a student opens the mess-token pages, the `ContextSituationBar` (the "label thing" at the top) reflects the **live** token state of that specific student — count, active vs none, eligible vs ineligible, and for event tokens the event title + live expiry — instead of the currently hardcoded status labels.

## Scope
**In scope**
- `src/app/(student)/student/mess/token/page.tsx` — derive `statusPill` / `statusSummary` / `severity` from `data` (live), not literals.
- `src/app/(student)/student/mess/token/[eventId]/page.tsx` — lift the event-token live state (title, expiry, token presence) from `MyEventToken` so the bar shows the **correct event's** status instead of a hardcoded "Active Token".
- Keep the bar's *other* fields (`roleLabel`, `purpose`, `why`, action links) as literals — those are genuinely static; only the **status** fields become reactive.

**Out of scope**
- The 40 other `ContextSituationBar` usages across the repo (the "lots of components" symptom). This pass targets **mess token** only, per your answer.
- `MyEventToken`'s own card rendering (already reactive — it already fetches and shows loading/error). Only its *state* needs lifting.
- Backend changes to `/api/mess/my-token` or `/api/mess/special-events/*`.

## Context

**Discovered facts** (technical, verified from repo)
- `mess/token/page.tsx` already fetches `/api/mess/my-token` via `useApiResource` and has `mealTokens` + `eligibility` live. **But** `statusPill`, `statusSummary`, and `severity` are computed from `mealTokens.length` only — they ignore `eligibility` (the stored "why you have no token" reason) and read as generic copy. The empty-state card *below* the bar already uses `eligibility.reason` via a static `REASON_LABEL` map, so the bar and the card can disagree: bar says "No active token" while the card says "You opted out of this meal".
- `mess/token/[eventId]/page.tsx` passes a `ContextSituationBar` with `statusPill="Active Token"` and `statusSummary` hardcoded — **before** `MyEventToken` has even fetched. If the event token is missing/expired/revoked, the bar still claims "Active Token".
- `MyEventToken` (the child) does the live fetch: `GET /api/mess/special-events` (event meta) + `GET /api/mess/special-events/{id}/token` (token payload). Its `loading` / `error` / `data` state is local to it, so the parent page can't see it to drive the bar.
- `useApiResource` caches per-URL with a TTL and exposes `data`, `loading`, `error`, `refresh`.
- The "no active token" branch on the daily page already renders `eligibility.reason` (a static `REASON_LABEL` map with a fallback), so that part is *nearly* right — the gap is purely the bar's status fields.

**Product/business constraints** (none supplied yet)
- No business rule about token expiry windows or eligibility reasons was supplied by you; the eligibility `reason` enum (`HOSTELLER_ON_LEAVE`, `HOSTELLER_OPTED_OUT`, `DAY_SCHOLAR`, `NO_PREFERENCE`, `SUSPENDED`, `GRADUATED`) is read from the DB column and is a technical fact, not an invented business rule.

**Assumptions**
- The bar should show the **same** copy the empty-state card shows (reason + explanation) so the two can't disagree. *Flag for confirmation.*
- For the event page, "Active Token" should only appear when `data.token` exists **and** `expiresAt` is in the future; otherwise the bar shows a "No active event token" state. *Flag for confirmation.*
- `roleLabel`, `purpose`, `why`, and the two action links stay literal. *Assumed, not confirmed.*

**Dependencies and constraints**
- `MyEventToken` is shared — only lift its *state* up; don't rewrite its card. It stays the source of truth for the token payload.
- No new dependencies; `useApiResource` + existing `lucide` icons already present.

## Risk Review
| Risk area | Applies? | Required handling |
| --- | --- | --- |
| Security/privacy | No | Token code display unchanged; no new fields exposed. |
| Persistent data/migration | No | Read-only client changes; no DB writes. |
| External effects/cost | No | Existing dev endpoints only. |
| Compatibility/API | No | No contract change; only the bar's visible status text. |
| UX/accessibility | **Yes** | The bar is a key landmark. Verify: (a) when `loading`, bar shows a neutral "Loading…" pill, not a false "Active/None" claim; (b) `statusPill` text changes are not announced to SR in a way that's worse than the status quo (the bar currently has no `aria-live` — keep parity, don't regress); (c) contrast of the new status colors unchanged. Manual UX check. |

## Acceptance Criteria

### AC-001: Daily bar status mirrors the live empty/active state
- **Scenario:** student on `/student/mess/token` with **no** meal tokens today and an `eligibility` reason present.
- **Action:** page loads; `useApiResource` resolves.
- **Expected:** `statusPill` reads "No active token" **and** `statusSummary` reads the same reason copy the empty-state card shows (e.g. "You opted out of this meal"), with `severity` = "info" (not "ok").
- **Must not:** show a status summary that contradicts the card below it; must not claim a token is active.
- **Verification:** manual — load the page in the two states (no-token with reason, with-token) and read the bar vs the card.
- **Environment/safety:** dev server, mock or local DB. No prod.
- **Priority:** Required

### AC-002: Daily bar with tokens present
- **Scenario:** student on `/student/mess/token` with ≥1 `mealTokens`.
- **Action:** page loads.
- **Expected:** `statusPill` = "N active token(s)" (already live today — keep), `severity` = "ok", `statusSummary` stays the active-token copy.
- **Must not:** regress the existing active-token copy.
- **Verification:** manual — load with a live token.
- **Priority:** Required

### AC-003: Loading shows a neutral bar, not a false claim
- **Scenario:** first paint, `useApiResource` still `loading`.
- **Action:** page renders.
- **Expected:** bar `statusPill` = "Loading…" (or the existing `PageLoading` branch is retained), `severity` = "info". No "Active token" / "No active token" claim while data is pending.
- **Must not:** flash a wrong status then correct it.
- **Verification:** manual — throttle network or add a temporary delay; observe the bar during load.
- **Priority:** Important

### AC-004: Event bar reflects the specific event token
- **Scenario:** student on `/student/mess/token/{eventId}` where the event **has** a live, unexpired token.
- **Action:** page + `MyEventToken` load; event meta + token resolve.
- **Expected:** bar `statusPill` = "Active token", `statusSummary` names the **event title** and its live `expiresAt` ("Show this token for *<event>* until *<expiry>*").
- **Must not:** show the event title from a *different* event; must not say "Active Token" when the token is expired/missing.
- **Verification:** manual — open an event with a valid token and one without.
- **Priority:** Required

### AC-005: Event bar with no/invalid token
- **Scenario:** student on `/student/mess/token/{eventId}` where the event has **no** active token (never issued, used, revoked, or expired).
- **Action:** `MyEventToken` resolves with no token / error.
- **Expected:** bar `statusPill` = "No active event token", `severity` = "warn", `statusSummary` explains ("No token available for this event — check the event menu or contact the mess in-charge.").
- **Must not:** keep the hardcoded "Active Token".
- **Verification:** manual — open an event with no token.
- **Priority:** Required

### AC-006: Bar fields that are truly static stay static
- **Scenario:** any mess-token page.
- **Action:** inspect the bar.
- **Expected:** `roleLabel`, `purpose`, `why`, `primaryAction`, `secondaryAction` render as before (literal). Only `statusPill` / `statusSummary` / `severity` are now data-driven.
- **Must not:** churn the static copy.
- **Verification:** code review — confirm only the status fields changed.
- **Priority:** Optional

## Blocking Decisions
Resolved — the operator said "complete all", which authorizes the two gated items:
- **A-01 / STU-03 (mock-session auth):** approved and implemented. `src/lib/mock/fetchShim.ts` now decodes the mock JWT's `sub` claim and returns the matching `MOCK_USER`. Production auth is untouched (mock mode hard-gates on `NODE_ENV`).
- **A-02 / STU-09 (legacy deletion):** approved and implemented. `StudentDashboardShell.tsx` + `legacy-home.tsx` deleted; `src/app/(student)/student/page.tsx` doc comment updated.
- **STU-04 (student mock fixtures):** implemented — `src/lib/mock/studentData.ts` added, spread into `MOCK_DATA`.

## Verification Plan
| Criterion | Verification evidence | Status |
| --- | --- | --- |
| AC-001 | manual: no-token-with-reason state, bar matches card | Pending (manual) |
| AC-002 | manual: active-token state | Pending (manual) |
| AC-003 | manual: loading state shows neutral pill | Pending (manual) |
| AC-004 | manual: event with live token shows title + expiry | Pending (manual) |
| AC-005 | manual: event without token shows "No active event token" | Pending (manual) |
| AC-006 | code review: only status fields are now derived | **Done** (this pass) |
| `npx tsc --noEmit` | 0 errors project-wide | **Done** (0 errors) |
| `npm run test:unit` | 60 passed, 0 failed | **Done** |


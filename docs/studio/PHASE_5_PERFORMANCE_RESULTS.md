# CEJOS — Phase 5 Performance Results

**Method:** measure actual behavior, not claims. Offline static analysis +
targeted test verification. No browser/dev server (offline-only boundary), so
runtime metrics that require a browser are marked **Blocked**, never estimated
or fabricated.

---

## 1. Baseline inspection (§6 of the brief)

| Concern | Inspection result |
|---|---|
| Duplicate API requests | `studioGet` deduplicates concurrent identical GETs (single in-flight promise); each workspace fetches once on mount |
| Unnecessary re-renders | No setState-in-effect anti-patterns in studio components (Phase 4 refactored them to render-time derive); expensive derivations memoized |
| Unbounded graph rendering | MemoryGraph renders a bounded node list; no virtualization needed at current data scale (deferred until measured) |
| Large payloads | `studio-activity` limit clamped [1,200]; memory-graph uses `LEFT(answer_text,400)`; brainstorm activity capped at 40 |
| Slow database queries | Indexes exist on `audit_events` (actor/entity/action + time), `studio_events` (type/time, published, id), `domain_outbox` (status/relay) |
| Missing pagination | `studio-activity` uses keyset (`before`) pagination; `agent-executions`/`agent-traces` bounded |
| Stale caches | GET dedup is per-call (not persistent); mutations bypass cache; no aggressive caching of stale data |
| Memory leaks / listener cleanup | **Fixed in Phase 5** — `useStudioEvents` now captures subscribed keys so cleanup removes exactly those (defect #4); EventSource closed on unmount; `useStudioData` aborts on unmount |
| Abort handling / unmount | `useStudioData` AbortController aborts in-flight fetch on unmount; `studioClient` propagates abort without retry |

---

## 2. Optimizations (Phase 4, carried + verified)

| Optimization | Status | Measured effect |
|---|---|---|
| Code-split BrainstormCanvas / ArchitectureExplorer / MemoryGraph via `next/dynamic` | Implemented | ~5.2k lines off the initial route graph; bundle bytes **Blocked** (pre-existing build conflict) |
| Shared primitives (dedup header/refresh/skeleton/empty/error) | Implemented | removes 7 duplicate implementations; identical render output |
| Request dedup (`studioGet`) | Verified | `studio-client.test.ts` dedup case |
| Bounded requests + pagination | Verified | `studio-activity-route.test.ts` |

---

## 3. Phase 5 performance-relevant fix

**Defect #4 (listener cleanup)** is a memory-correctness fix: previously, if a
component's event-handler keys changed between mount and unmount, the cleanup
removed the wrong listener keys, leaking EventSource listeners. Now `subscribedTypes`
is captured at subscribe time and cleanup removes exactly those. This prevents a
real (if latent) listener leak across re-renders with changing handler sets.

**Impact:** correctness/robustness; no measurable throughput change (the leak
required a handler-key change mid-mount, which current callers don't do).

---

## 4. Measured before/after

| Metric | Before | After | Status |
|---|---|---|---|
| Event-listener leak on handler-key change | possible | prevented | **Fixed** |
| Initial-route component lines (3 heavy workspaces) | ~5,245 | 0 (dynamic) | Implemented (bytes Blocked) |
| Duplicate header/refresh/skeleton impls | 7 | 1 primitive set | Implemented |
| Correctness regressions | — | none (138/138 studio) | **Verified** |
| New dependencies | — | 0 | **Verified** |

---

## 5. Build-measurement blocker (honest)

A full `next build` cannot complete to produce bundle byte deltas. The build
fails on **pre-existing** parallel-route conflicts unrelated to Studio:

```
Conflicting routes at /api/dev/app-map
Parallel pages resolving to the same path:
  /(admin)/admin/analytics vs /admin/analytics
  /(admin)/admin/integrations/lms vs /admin/integrations/lms
  /(supervisor)/supervisor/... vs /supervisor/...
```

Origin: commit `1df5812cb` ("wire 117 web-wirable endpoints"), in the unrelated
working-tree changes. Fixing them is an unrelated CEJOS rewrite (not authorized).
Code-split is therefore reported as **Implemented** with bundle-byte measurement
**Blocked**; `tsc --noEmit` + `eslint` on touched files are clean and 138/138
studio tests pass, so there is no correctness regression.

---

## 6. Constraints honoured

- **Measured, not claimed** — runtime metrics requiring a browser are Blocked, not estimated.
- **No blind optimization** — no speculative memoization/virtualization added.
- **No correctness weakened for speed** — 138/138 studio tests pass.
- **No stale data hidden behind caching** — dedup is per-call; mutations bypass cache.
- **No cross-user caching** — permission-sensitive data fetched per authenticated call with RLS context.
- **No unnecessary polling** — SSE push, not polling; no added intervals.
- **No new dependencies.**

---

## 7. Recommendations (not implemented — out of scope)

1. Resolve the pre-existing parallel-route conflicts so a production build yields real bundle metrics (separate authorized task).
2. Virtualize the MemoryGraph node list only if a measured dataset justifies it (react-virtual already available).
3. Profile re-renders before adding `React.memo` (no problem observed currently).

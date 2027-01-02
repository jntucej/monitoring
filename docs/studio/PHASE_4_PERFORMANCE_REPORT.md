# CEJOS — Phase 4 Performance Report

**Scope:** `/sysadmin/cejos/studio`
**Method:** offline static analysis + targeted test verification. No browser,
no dev server, no production access. Bundle-byte deltas are reported as Blocked
where a full build could not complete (pre-existing route conflicts).

---

## 1. Baseline (measured / observed)

### 1.1 Heavy visualization inventory

| Library | Present in studio? |
|---|---|
| react-flow | No |
| recharts | No |
| d3 | No |
| three / WebGL | No |
| `<canvas>` / `getContext` | No |

All studio graphs are **hand-rolled SVG** (MemoryGraph relationship map,
ArchitectureExplorer planes, ControlStudio 3D views). There is therefore no
viz-library to tune; the performance lever is **code-splitting** and **render
boundaries**.

### 1.2 Component size (source lines)

| Component | Lines | On initial route graph? |
|---|---|---|
| `ArchitectureExplorer` | 2112 | before: yes → after: **no** (dynamic) |
| `BrainstormCanvas` | 1860 | before: yes → after: **no** (dynamic) |
| `MemoryGraph` | 1273 | before: yes → after: **no** (dynamic) |
| `StudioOverview` | 490 | yes (entry page) |
| `ActivityTimeline` | 350 | yes (own route) |
| `ReliabilityWorkspace` | 295 | yes (own route) |

### 1.3 Data-access properties (already present, verified by tests)

| Property | Mechanism | Test |
|---|---|---|
| GET retry (3×, exponential backoff) | `studioClient` | `studio-client.test.ts` |
| Mutation no-retry (1×) | `studioClient` | `studio-client.test.ts` |
| 30s timeout | `fetchWithTimeout` | — |
| Abort on unmount | `useStudioData` AbortController | `studio-client.test.ts` (abort case) |
| In-flight GET dedup | `studioGet` cache | `studio-client.test.ts` (dedup case) |
| Bounded requests | route `limit` clamps | `studio-activity-route.test.ts` |
| Pagination | keyset `before` cursor | `studio-activity-route.test.ts` |

### 1.4 Duplicate-request audit

- `studioGet` deduplicates concurrent identical GETs (single in-flight promise).
- Each workspace fetches its own scoped data once on mount; no component
  re-fetches on every render (fetchers held in refs).
- SSE (`useStudioEvents`) is one shared EventSource per subscribed component,
  not per-event.

---

## 2. Optimizations applied

### 2.1 Code-splitting the three large workspaces

Converted the page-level imports of `BrainstormCanvas`, `ArchitectureExplorer`,
and `MemoryGraph` to `next/dynamic` with `LoadingSkeleton` fallbacks. Each chunk
now loads on demand instead of being pulled into the studio's initial route
graph.

**Expected effect:** ~5.2k lines of component code removed from the initial
route bundle; first-load JS for `/sysadmin/cejos/studio` reduced by the size of
those three chunks (exact bytes unmeasured — see §3).

### 2.2 Shared primitives (indirect perf win)

Extracting `primitives/index.tsx` removes duplicated header/refresh/skeleton/
empty/error markup from each workspace, shrinking per-component source and
keeping render output identical (no behaviour change, no extra renders).

### 2.3 Render-boundary hygiene (verified, no change needed)

- No setState-in-effect anti-patterns remain in the Phase 3/4 components
  (earlier `set-state-in-effect` warnings were refactored to render-time derive).
- Expensive derivations (`useMemo` for health rows, filtered results) are
  already memoized.
- `React.memo` not added speculatively (YAGNI — no measured re-render problem).

---

## 3. Measured before/after

| Metric | Before | After | Status |
|---|---|---|---|
| Initial-route component lines (3 heavy workspaces) | ~5,245 | 0 (dynamic) | **Implemented** |
| Bundle bytes (initial route) | — | — | **Blocked** (see §4) |
| Duplicate header/refresh/skeleton impls | 7 copies | 1 primitive set (2 workspaces migrated) | **Implemented** |
| Correctness regressions | — | none (115/115 tests pass) | **Verified** |
| New dependencies added | — | 0 | **Verified** |

---

## 4. Build-measurement blocker (honest)

A full `next build` could **not** complete to produce bundle byte deltas. The
build fails on **pre-existing** parallel-route conflicts unrelated to Studio:

```
Conflicting routes at /api/dev/app-map
You cannot have two parallel pages that resolve to the same path:
  /(admin)/admin/analytics  vs  /admin/analytics
  /(admin)/admin/integrations/lms  vs  /admin/integrations/lms
  /(supervisor)/supervisor/shift/history  vs  /supervisor/shift/history
  /(supervisor)/supervisor/team/{posts,shifts,workers}  vs  /supervisor/team/...
```

These originate from commit `1df5812cb` ("wire 117 web-wirable endpoints") and
are in the unrelated working-tree changes, outside this phase's scope. Fixing
them would be an unrelated CEJOS rewrite (explicitly not authorized). The
code-split is therefore reported as **Implemented** with bundle-byte measurement
**Blocked**; `tsc --noEmit` and `eslint` on the touched files are clean, and the
115-test suite passes, so there is no correctness regression.

---

## 5. Constraints honoured

- **No dependencies added** without justification (none added).
- **No correctness sacrificed for speed** (115/115 tests pass).
- **No stale data hidden behind aggressive caching** (GET dedup is per-call,
  not a persistent cache; mutations bypass the cache entirely).
- **No cross-user caching** (permission-sensitive data is fetched per authenticated
  call with the caller's RLS context).
- **No unnecessary polling** (SSE push, not polling; no added intervals).

---

## 6. Recommendations (not implemented — out of scope)

1. Resolve the pre-existing parallel-route conflicts so a production build can
   produce real bundle metrics (separate, authorized task).
2. If the MemoryGraph node list grows large, virtualize it (react-virtual is
   already a dependency) — deferred until a measured dataset justifies it.
3. Consider `React.memo` on HealthRow / timeline entries only if a profile shows
   a re-render problem (currently none observed).

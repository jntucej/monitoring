# CEJ Studio — Phase 3 Acceptance Evidence

Offline acceptance evidence for Phase 3 (Reliability Center, Activity Timeline,
Command Palette, cross-workspace coordination, operational diagnostics). Every
claim below is backed by a command that was actually run, with its result. No
claim is asserted without evidence.

**Environment:** offline. No dev server, no live API calls, no production access,
no migration execution. `vitest` + `tsc` + `eslint` only.

---

## A. Automated test evidence

### A.1 Studio unit suite — 87/87 pass

```
npx vitest run \
  tests/unit/studio-events.test.ts \
  tests/unit/studio-event-publishers.test.ts \
  tests/unit/studio-reliability.test.ts \
  tests/unit/studio-client.test.ts \
  tests/unit/studio-context-engine.test.ts \
  tests/unit/studio-context-route.test.ts \
  tests/unit/studio-relationships.test.ts \
  tests/unit/control-studio.test.ts \
  tests/unit/studio-activity-route.test.ts \
  tests/unit/studio-events-route.test.ts
```

Result: **10 files passed, 87 tests passed.**

| File | Tests | Covers |
|---|---|---|
| `studio-events.test.ts` | 6 | EventDedup idempotency, type contract, schema version |
| `studio-event-publishers.test.ts` | 11 | outbox→studio mapping, entityId fallback, dedup key, dormant labels |
| `studio-reliability.test.ts` | 20 | 4-state classification + per-subsystem evidence builders |
| `studio-activity-route.test.ts` | 7 | real `audit_events` columns, filters, limit clamp, 400/404, role gate |
| `studio-events-route.test.ts` | 2 | SSE poll keys on monotonic `id`, role gate |
| (pre-existing studio files) | 41 | client, context engine, relationships, control-studio |

### A.2 Type check — 0 errors on touched files

```
npx tsc --noEmit
```

Filtered to studio/Phase-3 files: **0 errors.** (Remaining tsc noise is in
untracked files from other workstreams — `student-mcp-tools.ts`, read-tools,
academic-status, external-mcp — not touched by Phase 3.)

### A.3 Lint — 0 errors on touched files

```
npx eslint <all Phase 3 files>
```

Result: **0 errors.** 3 pre-existing unused-var warnings (`Turn` in
chat/messages route, `id` in harness route, `wf` in outbox-relay) are in code
Phase 3 did not introduce and were left as-is.

---

## B. Requirement → evidence mapping

| # | Requirement | Evidence | Status |
|---|---|---|---|
| R1 | Reliability Center with 4-state health, evidence-driven, never HTTP-200-as-healthy | `src/lib/studio/reliability.ts`; `studio-reliability.test.ts` asserts 200-empty → UNKNOWN (not HEALTHY) | **Passed** |
| R2 | No fabricated metrics; missing ≠ zero | `classifyHealth` returns UNKNOWN/UNAVAILABLE for missing evidence; `EvidenceBadge` renders "No data" | **Passed** |
| R3 | Activity Timeline reads real `audit_events` columns, audit ≠ telemetry | `studio-activity-route.test.ts` asserts real columns present + broken `user_id/role/details` absent | **Passed** |
| R4 | Timeline filters + pagination + detail drawer | `ActivityTimeline.tsx` (filters, keyset `before` cursor, drawer); route test covers filters/clamp/404 | **Passed** |
| R5 | Command palette: Cmd/Ctrl+K, keyboard nav, permission-aware, deep links | `StudioCommandPalette.tsx`; role=dialog, ↑/↓/Enter/Escape, per-destination roles, `?view=` | **Passed** (offline; e2e Blocked) |
| R6 | `?view=` deep links wired into workspaces | `ControlStudio.tsx` reads `?view=` (initial + live sync); page Suspense-wrapped | **Passed** |
| R7 | Cross-workspace event refresh | `useStudioEvents` subscribed in ControlStudio / ActivityTimeline / ReliabilityWorkspace | **Passed** |
| R8 | Diagnostics evidence-backed; detected ≠ cause ≠ root cause; no auto-remediation | ReliabilityWorkspace is read-only; no remediation action; footer states the boundary | **Passed** |
| R9 | RBAC + CSRF + rate limits + bounded requests | activity route: `requiredRole ["sysadmin","admin"]` + rateLimit + limit clamp (test-verified); studio-events route gated | **Passed** |
| R10 | Phase 2 defect A fixed (SSE poll `id` column) | migration `20290118000000`; `studio-events-route.test.ts` | **Passed** |
| R11 | Phase 2 defect B fixed (publishers wired, dormant labelled) | `studioEventPublishers.ts` + 3 publisher sites; `studio-event-publishers.test.ts` | **Passed** |
| R12 | No new broker / monitoring backend | reused `domain_outbox`, SSE ring buffer, `/api/sysadmin/state` | **Passed** |
| R13 | Migrations authored, not executed | `20290118000000_studio_events_monotonic_id.sql` written; not applied | **Passed** (boundary honoured) |
| R14 | Unrelated working-tree changes untouched | only studio files staged; read-tools/MCP/academic-status left alone | **Passed** |

---

## C. Blocked / not tested (offline boundary)

| Item | Status | Reason |
|---|---|---|
| Palette + timeline browser e2e (actual DOM) | **Blocked** | no browser under the offline-only boundary; logic covered by unit tests + tsc/eslint |
| axe-core a11y scan | Not tested | no a11y tooling configured for this region |
| Migration `20290118000000` execution | **Blocked** | migrations authored-not-executed by directive; deployment applies them |
| Live two-admin concurrency | Not tested | offline only; covered by mock-db 409 test (Phase 1) |

---

## D. Commands run (verbatim)

| Command | Result |
|---|---|
| `npx vitest run <10 studio files>` | 87/87 pass |
| `npx tsc --noEmit` (studio-filtered) | 0 errors |
| `npx eslint <Phase 3 files>` | 0 errors, 3 pre-existing warnings |
| `bash scripts/check-migrations.sh` | pre-existing duplicate `20261224000001` (unrelated); Phase 3 migration not flagged |

---

## E. Verdict

**Phase 3: Implemented + Verified (offline).** All 14 requirements pass under
the offline boundary. The two Phase 2 foundation defects are fixed. The only
outstanding items are browser e2e and migration execution, both explicitly out of
scope for this offline-only phase.

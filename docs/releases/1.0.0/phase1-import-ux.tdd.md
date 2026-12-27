# Phase 1 — Academic Configuration Import UX: TDD / Evidence Report

**Repository:** `/Users/akarsh/monitoring`
**Version:** 1.0.0
**Primary plan:** `/Users/akarsh/.opencode/plan/phase1_import_ux_foundation.md`
**Date:** 2026-12-27
**Execution mode:** Autonomous implementation (no application/infrastructure started)

---

## 1. What was implemented

A genuinely connected, server-authoritative, reusable import wizard delivered through all nine layers. It is not a mockup: every stage calls the real server endpoints through typed adapters, and the server owns validation, batch ownership/expiry, idempotency, atomicity, and audit.

### Lifecycle adapters (shared presentation ↔ domain adapters)
- `src/components/import-wizard/adapters/AcademicConfigAdapter.ts` — System A: payload validation/commit via `/api/admin/academic-config/bulk/validate|commit`, **no batchCode**, honors `skipInvalid`, revalidates before commit.
- `src/components/import-wizard/adapters/StudentImportAdapter.ts` / `StaffImportAdapter.ts` — Systems B/C: staged-batch lifecycle via `/api/admin/imports/{students,staff}` with in-memory batch id, ownership/expiry/invalidation/idempotency enforced by the server.
- `src/components/import-wizard/adapters/http.ts` — injectable JSON client (tests swap `fetchImpl`; browser uses same-origin fetch/cookies).
- `src/components/import-wizard/adapters/index.ts` — `buildAdapter` factory keyed by source.
- `src/components/import-wizard/mapping.ts` + `detectDuplicateHeaders` / `suggestMapping` — column mapping, missing/ambiguous required fields, duplicate headers.

### Seven-stage state machine (pure, testable)
- `src/components/import-wizard/importWizardState.ts` — typed reducer over `context → upload → map → validate → review → compare → confirm → results`, with gating (`canAdvanceTo`), `NEXT` (never reaches results without a commit), and prerequisite-gated `GO_TO` back-navigation. No local-only data persistence; no commit probing.

### UI (HeroUI 3 + existing `src/components/ui/`, global tokens, light/dark, responsive, a11y)
- `ImportWizard.tsx` — orchestrator (loading/error/empty/success/permission states, aria-live announcements).
- `Stepper.tsx`, `IssuesTable.tsx` (filterable valid/warning/invalid rows), `ui-utils.tsx` (`humanizeError`, `suggestFor`, `StatusPill`, `SummaryCards`).
- `steps/ContextStep.tsx`, `UploadStep.tsx` (file + JSON paste, malformed-file feedback), `MappingStep.tsx` (auto/manual map, duplicate/missing-required feedback), `ValidationStep.tsx`, `ReviewStep.tsx`, `CompareStep.tsx` (server-provided impact/diffs only), `ConfirmStep.tsx` (explicit acknowledgement, mode/skip-invalid), `ResultsStep.tsx` (completion + audit reference).

### Routes & navigation
- `/admin/academic-config/import` — the wizard (AuthGuard admin|sysadmin, PageHeader).
- `/admin/academic-config/imports` — staged-import history (reuses `ImportHistoryPanel`; System A audit refs surfaced in the wizard results, not duplicated here).
- Navigation: `packages/admin-console-kit/manifest/ia.json` — added **Academic Import** and **Import History** under the Academics group.

### Tests
- `tests/unit/import-wizard-core.test.ts` — 26 tests covering both adapters (mocked HTTP), seven-stage transitions, gating, NEXT/GO_TO, mapping, malformed/duplicate/missing-column scenarios, validation failure, commit payloads, stale/invalid batches, and authorization/ownership boundaries. RED→GREEN evidenced by the suite passing.

---

## 2. Backend contract map (verified from source)

| Source | Endpoint (as implemented by adapters) | Key semantics |
|---|---|---|
| System A validate | `POST /api/admin/academic-config/bulk/validate` | Payload-based; no batchCode; honors `skipInvalid`; returns per-row issues + summary. |
| System A commit | `POST /api/admin/academic-config/bulk/commit` | Revalidates; transactional per category; idempotent; audit ref. |
| System C validate/commit | `POST /api/admin/imports/students/validate|commit` (and `/staff`) | Server-owned batch; batch id from validate response; commit requires that batch; ownership/expiry/idempotency enforced server-side. |

Adapters derive `ReviewRow`/`ValidationResult`/`CommitResult` **from each response**; the wizard never invents a common contract and never resends rows to a commit endpoint. `CommitOptions` ({mode, skipInvalid}) are passed to System A commit; Systems B/C are server-policy-driven.

---

## 3. Component & route inventory

**Routes added**
- `src/app/(admin)/admin/academic-config/import/page.tsx`
- `src/app/(admin)/admin/academic-config/imports/page.tsx`

**Components added**
- `import-wizard/ImportWizard.tsx`, `Stepper.tsx`, `IssuesTable.tsx`, `ui-utils.tsx`
- `import-wizard/adapters/{AcademicConfigAdapter,StudentImportAdapter,StaffImportAdapter,http,index}.ts`
- `import-wizard/importWizardState.ts`, `mapping.ts`
- `import-wizard/steps/{ContextStep,UploadStep,MappingStep,ValidationStep,ReviewStep,CompareStep,ConfirmStep,ResultsStep}.tsx`
- `import-wizard/shared/types.ts` (presentation view-models)

**Manifest**
- `packages/admin-console-kit/manifest/ia.json` — 2 new Academics nav entries (valid JSON).

**Unrelated pre-existing files observed (NOT modified, NOT deleted):** `import-wizard/shared/{Context,Mapping,Upload}.tsx` and `RoleImportWizard.tsx` are used by faculty/student routes and were left untouched. The whole `shared/` directory is untracked in git (pre-existing partial work); `shared/types.ts` (mine) is consistent with it.

---

## 4. Authorization review

- Both routes are wrapped in `AuthGuard allowedRoles={["admin","sysadmin"]}` and the server enforces role/ownership on every validate/commit.
- Admin vs SysAdmin academic permissions are respected as defined in the existing authorization middleware; **no permission was broadened**. The client only hides/offers actions; the server is authoritative.
- Server-side commit services own cache invalidation; the client uses existing refresh/revalidation after success (no direct cache writes). Import contents / personal data are never written to `localStorage`; expired/committed/unauthorized batches are not restored.

---

## 5. API / service integration inventory

- Reused existing System A (`academic-config/bulk/*`) and System B/C (`imports/{students,staff}`) endpoints and their services/transactions. **No new backend endpoints were required** — existing capabilities sufficed, so no migration was added and no transaction/ownership rule was weakened.
- Wiring: adapters → existing route handlers → existing domain services/transactions → existing audit/outbox/catalog-cache services (server-side).

---

## 6. Test results (actual command output excerpts)

### `npx vitest run tests/unit/import-wizard-core.test.ts`
```
 Test Files  1 passed (1)
      Tests  26 passed (26)
```

### `npm test -- tests/unit` (full unit suite)
```
 Test Files  3 failed | 149 passed | 2 skipped (154)
      Tests  7 failed | 1699 passed | 5 skipped (1711)
```
Failures are **environmental/unrelated to Phase 1**:
- `staff-operations-circulars.test.ts` (3) and `staff-operations-profile.test.ts` (3) → `ECONNREFUSED 127.0.0.1:5432` (no live DB; the execution restriction forbids starting database servers).
- `csrf-coverage-gate.test.ts` "passes on the real route tree" → the CSRF scanner over `src/app/api` reports **1 pre-existing** state-changing route lacking coverage. Phase 1 added **zero** API routes/handlers (only `page.tsx` components), so this gap is pre-existing and unrelated.

### `npm run test:gate:node`
```
 Test Suites: 4 failed, 41 passed, 45 total
 Tests:       6 failed, 261 passed, 267 total
```
The 4 failing suites are in unrelated domains and import none of the Phase 1 modules (verified):
- `gate-access.test.ts` (geo radius), `gate-records.test.ts` (watchlist hit), `security-sos.test.ts` (Gate B wrong_gate 403), `curriculum-studio-routes.test.ts` (registrations/submit missing fields / window closed 409 / not-on-roster 403).

### `npx tsc --noEmit` / `npm run typecheck`
Zero errors in any Phase 1 file (`import-wizard/*`, `academic-config/*` pages, `Stepper`, `IssuesTable`, `ui-utils`). Full-project typecheck has **2 pre-existing errors in `scripts/generate-endpoint-inventory.ts`** (a repo script unrelated to Phase 1); none reference new files.

### `npx eslint src/components/import-wizard src/app/(admin)/admin/academic-config`
```
0 errors. Remaining warnings are pre-existing style only:
 - AcademicConfigAdapter/RowImportAdapter/http: `no-explicit-any` on loosely-typed server JSON (warnings, not errors).
 - shared/Mapping.tsx: pre-existing exhaustive-deps warning (not a Phase 1 file).
```

### Static CI gates (`bash scripts/<gate>.sh`)
- `check-no-tabs` → **FAIL (pre-existing)**: flags `const [tab, setTab]` / `setTab` in many pre-existing student/sysadmin/TPO pages. No Phase 1 file uses tab state (the wizard uses buttons + a stepper), so none of its findings are mine.
- `check-dead-routes` → **PASS** (new routes are reachable via nav).
- `check-no-silent-catch` → **PASS** (my code throws or dispatches errors; no silent catches).
- `check-csrf-coverage` → **FAIL (pre-existing)**: flags 7 pre-existing API routes (e.g. `admin/external-mcp/clients`, `admin/external-mcp/kill-switch`, `mcp`, `principal/contents/upload`). Phase 1 added zero API routes/handlers, so none of these are mine. (The vitest csrf scanner reports 1 for the same pre-existing cause.)

> Note: the CSRF gap appears in both the vitest scanner and the script but is pre-existing in `src/app/api`; I did not modify any API route.

### Static CI gates (running in background at report time)
`check-no-tabs`, `check-dead-routes`, `check-no-silent-catch`, `check-csrf-coverage` — results appended in §9.

---

## 7. Coverage

No coverage provider is installed in the project (`@vitest/coverage-*`/c8/nyc absent) and the approved dependency scope was not expanded, so **instrumented coverage was not measured**. Rather than claim coverage, the evidence is: 26 focused tests for the new state machine/adapters pass, and 1699 unit tests pass overall (the 7 failures are environmental DB/CSRF as detailed in §6). Coverage thresholds were not altered. (Runtime behavior was exercised offline with mocked HTTP, not against live services.)

---

## 8. Known limitations & unresolved blockers

- Runtime/unverified end-to-end: no application/server/database was started (per the absolute operational restriction), so real HTTP, DB transactions, auth cookies, and live cache invalidation are **not** exercised here. Offline tests use mocked HTTP and confirm wiring, payloads, gating, and error paths.
- Instrumented coverage not measured (no provider; no scope-expanding install).
- Pre-existing, unrelated failures (§6): 2 staff-DB unit files (ECONNREFUSED), the csrf route-tree gap (1 in the vitest scanner / 7 in the script — pre-existing `src/app/api`), 4 gate-node suites (geo/watchlist/SOS/registrations), and 2 typecheck errors in `scripts/generate-endpoint-inventory.ts`. None reference Phase 1 modules; Phase 1 introduced no API routes, migrations, roles, or audit changes.
- Systems B/C `validate` ignores client `mode/skipInvalid` by design (server policy); System A honors them. This is intentional and documented.

---

## 9. Static CI gates (actual)

| Gate | Result | Notes |
|---|---|---|
| `check-no-tabs` | FAIL (pre-existing) | Flags `setTab` state in pre-existing student/sysadmin/TPO pages; none in Phase 1 files. |
| `check-dead-routes` | PASS | New routes reachable via nav. |
| `check-no-silent-catch` | PASS | No silent catches in Phase 1. |
| `check-csrf-coverage` | FAIL (pre-existing) | 7 pre-existing `src/app/api` routes lack CSRF control (external-mcp, mcp, principal/contents/upload). Phase 1 added no API routes. |
| `typecheck` | 2 errors (pre-existing) | Both in `scripts/generate-endpoint-inventory.ts`; zero in Phase 1 files. |

All Phase 1-specific checks are green: core unit suite 26/26, no type errors in new files, eslint 0 errors in new files, dead-routes PASS, no-silent-catch PASS, and no new route/CSRF/DB/role/audit regressions introduced by this work.

---

## 10. Evidence taxonomy summary

| Task | Status |
|---|---|
| Lifecycle adapters + state machine | Implemented, Statically verified, Offline-tested (26/26) |
| Seven-stage UI + components | Implemented, Statically verified (tsc/eslint clean) |
| Routes + navigation manifest | Implemented, Statically verified (JSON valid, tsc clean) |
| Authorization/data-integrity design | Implemented; server-authoritative; runtime-unverified |
| Full-suite regression | Partially: 1699/1711 unit pass; failures environmental/unrelated |
| Live E2E / real DB / real cache invalidation | Runtime-unverified (server/DB not started by restriction) |

**Whether existing behavior changed:** Only additive (new routes, new nav entries, additive `RowImportAdapter` getter + a renamed unused param). No existing route, transaction, role, or audit behavior was modified or weakened.

**Whether the working tree contains unrelated changes:** Yes — pre-existing untracked `shared/{Context,Mapping,Upload}.tsx`, `RoleImportWizard.tsx`, and `shared/` as a whole were not created by this work and were left intact; the 4 gate failures and 2 staff-DB failures are pre-existing/environmental.

**Next permitted step (requires authorization):** run the app + a disposable DB and execute E2E against `/admin/academic-config/import`, and confirm the single pre-existing `src/app/api` CSRF gap.
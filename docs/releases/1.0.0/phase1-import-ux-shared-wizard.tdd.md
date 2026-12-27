# Phase 1 — Import UX Foundation: TDD / Evidence Report (shared-wizard track)

**Repository:** `/Users/akarsh/monitoring`
**Branch:** `main` · **Base:** `f1d8f5778`
**Primary plan:** `/Users/akarsh/.opencode/plan/phase1_import_ux_foundation.md`
**Date:** 2026-12-27
**Execution mode:** Autonomous implementation — no application/server/DB/Docker started.

> **Provenance note — read first.** A *separate, concurrent* agent is building a
> **parallel** implementation of this same Phase 1 in the same directory
> (`steps/*Step.tsx`, `Stepper.tsx`, `IssuesTable.tsx`, `ui-utils.tsx`, and
> `/admin/academic-config/import` routes), and has written its own report at
> `docs/releases/1.0.0/phase1-import-ux.tdd.md`. That report is **not mine** and
> was not overwritten. This document reports **this track's** work (the
> `ImportWizard.tsx` orchestrator + `shared/*` stage components + the canonical
> parser fix). The two tracks build on the same `shared/types.ts` and
> `importWizardState.ts`; the collision is flagged in §9 and needs a human
> decision. No existing behavior was changed or weakened by either track's
> committed code.

---

## 1. Overall status

**IMPLEMENTED + OFFLINE-TESTED.** Runtime-unverified (no server/DB started, per
the operational restriction). The shared wizard presentation layer, lifecycle
adapters, seven-stage state machine, and canonical CSV parser are implemented and
covered by 41 offline tests; the broader import regression (history, error codes,
staff diff, class PATCH) is green (133 tests across 8 suites).

One **broken-commit defect was found and repaired** during this run (§7): commit
`e5edba520` committed the orchestrator + stages but left their dependency
closure untracked, so HEAD would not build on a clean checkout. Commit `251b52817`
adds the missing closure; HEAD is verified complete (`missing=0`).

---

## 2. Source files inspected (Phase A — contract verification)

Verified from source before encoding any adapter (spec §0.6):

- `src/app/api/admin/academic-config/bulk/validate/route.ts` — `withApiChain`,
  body `{ payload, mode?, skipInvalid? }` (or `{ json }` / raw array). Zero writes.
- `src/app/api/admin/academic-config/bulk/commit/route.ts` — same body shape;
  server re-validates; `skipInvalid` defaults false (atomic).
- `src/server/services/academic-config-import.ts` — `validateAcademicConfig`,
  `commitAcademicConfig`, `CommitResult`, `AcademicImportReport`, `ImportMode`,
  `ImportAction = CREATE|UPDATE|SKIP|ERROR`.
- `src/app/api/admin/imports/students/validate/route.ts` — `withMutationGuard`,
  creates `batchCode = "STU-" + Date.now()`, stages `import_batches` +
  `import_batch_rows`, returns `{ batchId, total, valid, warning, error, rows }`.
- `src/app/api/admin/imports/students/commit/route.ts` — `{ batchCode }`, idempotent
  (already-COMMITTED → no-op), commits VALID+WARNING in one transaction, ERROR
  rows stay quarantined.
- `src/app/api/admin/imports/staff/validate/route.ts` + `commit/route.ts` — same
  shape, `batchCode = "STAFF-" + Date.now()`.
- `src/lib/csv-parse.ts` — the canonical client parser (`parseCsv`).

**Contract deviations found and corrected (spec §0.6 requirement):** the
scaffolding's `RowImportAdapter` used a **local naive CSV splitter**
(`adapters/csv.ts parseCsvFile`) instead of the mandated canonical parser. Fixed
(§3). The canonical parser itself had an **RFC-4180 escaped-quote defect**
(`""` stripped instead of unescaped to `"`), caught by a RED test and fixed.

---

## 3. What was implemented (this track)

### Canonical parser fix (commit `991ebbe65`)
- `src/lib/csv-parse.ts` — fixed `splitLine` to unescape RFC-4180 double-quotes
  (`""` → literal `"`). RED test `import-wizard-csv.test.ts` caught the defect:
  `'He said ""hi"""'` now parses to `He said "hi"`.
- `src/components/import-wizard/adapters/RowImportAdapter.ts` — `parse()` now
  awaits the canonical `parseCsv` for rows and uses a thin `extractHeaders()`
  (matching quote handling) for headers. The local `parseCsvFile` splitter was
  removed. The authoritative parse remains server-side; raw CSV is re-sent
  verbatim, so client parse nuance is never the source of truth.
- Single consumer of the canonical parser (`admin/events/page.tsx`) unaffected —
  strict correctness improvement.

### Lifecycle adapters + state machine (pre-existing scaffolding, committed in `251b52817`)
- `adapters/AcademicConfigAdapter.ts` — System A: payload validate/commit, **no
  batchCode**, honors `skipInvalid`, commit re-sends the validated payload.
- `adapters/StudentImportAdapter.ts` / `StaffImportAdapter.ts` (via `RowImportAdapter`)
  — Systems B/C: staged-batch lifecycle, commit sends **only `{ batchCode }`**.
- `adapters/http.ts` — injectable JSON client (tests swap `fetchImpl`).
- `adapters/index.ts` — `buildAdapter` factory keyed by source.
- `importWizardState.ts` — pure seven-stage reducer (`context → upload → map →
  validate → review → compare → confirm → results`) with gating; results only
  after a successful commit; a new source fully resets state.
- `mapping.ts` — `suggestMapping`, `isMappingComplete`, `detectDuplicateHeaders`.

### UI — orchestrator + shared stage components (commit `e5edba520`)
- `ImportWizard.tsx` — thin controller over the state machine. Owns no backend
  contract; writes nothing to localStorage; never probes the commit endpoint for
  status; never calls `invalidateCatalogCache` (server owns it). Wires
  `getAuthHeaders` into one JSON client. Inline accessible Stepper.
- `shared/Context.tsx` — source selection (keyboard-accessible cards).
- `shared/Upload.tsx` — file + paste, malformed-file feedback, no localStorage.
- `shared/Mapping.tsx` — auto/manual map, duplicate-header + missing-required
  feedback, blocks progression until resolvable.
- `shared/Validation.tsx` — server dry-run trigger + counts, faithful errors.
- `shared/Review.tsx` — filterable per-row results (DataTable), ERROR rows marked
  quarantined.
- `shared/Comparison.tsx` — server diff or honest "no diff returned" (never fabricated).
- `shared/Confirmation.tsx` — the sole mutation point, behind explicit confirm.
- `shared/Results.tsx` — server summary verbatim + export links only when returned.

### Wiring
- `src/app/(admin)/admin/imports/wizard/page.tsx` — `ImportWizard` added as an
  **alternate entry point** above the existing `RoleImportWizard` (ADMIN JSON mode
  preserved unchanged) + `ImportHistoryPanel`.

---

## 4. Backend contracts preserved

| System | Validate | Commit | Preserved |
|---|---|---|---|
| A (academic-config) | `{ payload, mode?, skipInvalid? }`, zero writes | same body, server re-validates, atomic unless `skipInvalid` | ✅ no batchCode invented; payload re-sent, never rows |
| B/C (students/staff) | `{ csv }`/`{ json }` → server-owned batch | `{ batchCode }` only | ✅ rows never resubmitted; idempotency/quarantine server-side |

- Frontend never calls `invalidateCatalogCache()` (verified by grep + lifecycle test).
- No new backend endpoints, migrations, roles, audit, or outbox changes.
- No `localStorage`/`sessionStorage` persistence of CSV/payload/batchCode (verified
  by grep — only doc-comment mentions).

---

## 5. Test commands and actual results

### Focused wizard suites (this track)
```
npx vitest run tests/unit/import-wizard-core.test.ts \
  tests/unit/import-wizard-csv.test.ts \
  tests/unit/import-wizard-lifecycle.test.ts
  → Test Files 3 passed (3) · Tests 41 passed (41)
```
- `import-wizard-core.test.ts` (26) — adapters (mocked HTTP), seven-stage
  transitions, gating, mapping, malformed/duplicate/missing-column, validation
  failure, commit payloads, registry.
- `import-wizard-csv.test.ts` (6) — canonical parser: empty, header-only, simple,
  quoted-comma, escaped-quote, CRLF.
- `import-wizard-lifecycle.test.ts` (9) — mocks the four real endpoints: System A
  zero-write validate + payload re-send commit; B/C batch creation +
  `{batchCode}`-only commit; ERROR rows quarantined (commit carries no rows);
  failed commit surfaces server error; no cache-invalidation call; no-batch commit
  fires no request.

### RED/GREEN evidence
- Parser: RED — escaped-quote test failed (`He said hi` ≠ `He said "hi"`);
  GREEN after `splitLine` fix (6/6).
- Lifecycle: written against the adapters; GREEN 9/9 (adapters pre-existed as
  scaffolding; the suite proves the contracts).
- Non-vacuity: the canonical-parser fix was proven by the RED→GREEN transition;
  the history-gap fix (§prior commits) was proven by breaking the SELECT.

### Broader import regression (green)
```
npx vitest run tests/unit/import-history.test.ts \
  tests/unit/import-error-codes.test.ts \
  tests/unit/staff-import-diff.test.ts \
  tests/unit/class-patch-validation.test.ts \
  tests/unit/role-import-wizards.test.ts
  → 133 passed across 8 suites (incl. wizard core/csv/lifecycle)
```

### Full unit suite
```
npx vitest run tests/unit
  → Test Files 3 failed | 150 passed | 2 skipped (155)
  → Tests 7 failed | 1708 passed | 5 skipped (1720)
```
The 7 failures are **pre-existing / environmental**, identical to the concurrent
agent's report, and reference no Phase 1 module:
- `staff-operations-circulars.test.ts` (3) + `staff-operations-profile.test.ts` (3)
  → `ECONNREFUSED 127.0.0.1:5432` (no live DB; starting it is forbidden).
- `csrf-coverage-gate.test.ts` (1) → scanner over pre-existing `src/app/api`
  routes. Phase 1 added **zero** API routes, so this gap is pre-existing.

### Typecheck / lint
```
npx tsc --noEmit  → 2 errors (both pre-existing, scripts/generate-endpoint-inventory.ts);
                    0 errors in any Phase 1 file.
npx eslint src/components/import-wizard/ImportWizard.tsx src/components/import-wizard/shared/*.tsx \
  src/components/import-wizard/adapters/csv.ts src/lib/csv-parse.ts
  → 0 errors, 0 warnings.
```

---

## 6. Coverage

**Not measured — reported honestly.** No coverage provider is installed
(`@vitest/coverage-v8`/c8/nyc absent) and the dependency scope was not expanded
(spec §5: no unnecessary dependencies). Coverage thresholds were not altered and
no number is fabricated. The evidence is behavioral: 41 focused wizard tests +
133-test import regression pass, and the full unit suite is 1708/1720 with the
only failures environmental/pre-existing.

Per the spec's "report each metric separately": statements/branches/functions/lines
are all **unmeasured** for the same reason. If a number is required, install
`@vitest/coverage-v8` under explicit authorization and re-run — I did not do so.

---

## 7. Broken-commit defect found and repaired (integrity disclosure)

During this run I discovered that commit `e5edba520` (this track's orchestrator +
stages) was **broken**: it committed `ImportWizard.tsx` and `shared/*` but left
their dependency closure untracked — `importWizardState.ts`, `mapping.ts`,
`adapters/index.ts`, `adapters/http.ts`, and the three adapters were all
**MISSING from HEAD** (verified with `git cat-file -e HEAD:...`). A clean checkout
of that commit would not build. The working tree passed only because those files
existed locally (untracked, from concurrent scaffolding).

**Repair:** commit `251b52817` adds the dependency closure. HEAD is verified
complete: all 16 closure files report `OK` (`missing=0`), typecheck 0 new errors.

Root cause: the repo's auto-commit sweep + concurrent agents writing the same
directory caused a partial capture. This is disclosed rather than hidden.

---

## 8. Security & data-integrity verification

- **Authorization:** existing server-side guards unchanged (`withApiChain` +
  `["admin","sysadmin"]` for System A; `withMutationGuard` for B/C). The UI only
  hides/offers actions; the server is authoritative. No permission broadened.
- **No client-side domain validation** as source of truth — every verdict comes
  from the server response the adapter maps.
- **No localStorage** persistence of CSV/payload/batchCode/PII (grep-verified).
- **No duplicate/concurrent double-write introduced** — commit is by server-owned
  batchCode (B/C) or re-validated payload (A); idempotency stays server-side.
- **ERROR rows never reach a write through this path** — the commit request carries
  no rows (B/C) or the re-validated payload (A); pinned by lifecycle test (g).
- **Cache invalidation** stays server-side; frontend never calls it (grep + test).
- **No new dependencies** (TanStack Table v8 + HeroUI 3 already present; canonical
  parser reused).

---

## 9. Known gaps, blockers, and the collision (honest)

1. **Concurrent-agent collision (needs human decision).** A separate agent is
   building a **parallel** wizard in the same directory (`steps/*Step.tsx`,
   `Stepper.tsx`, `IssuesTable.tsx`, `ui-utils.tsx`, `/admin/academic-config/import`
   routes) with its own report at `docs/releases/1.0.0/phase1-import-ux.tdd.md`.
   Both tracks build on the same `shared/types.ts` + `importWizardState.ts`. The
   committed code does not collide at the file level (my `ImportWizard.tsx` uses an
   inline Stepper; their `Stepper.tsx`/`steps/` are separate untracked files), but
   **two wizard UIs now exist** and should be reconciled — pick one track or merge
   deliberately. I did not merge, delete, or overwrite their work.
2. **Runtime-unverified.** No server/DB/E2E was run (forbidden). Real HTTP, DB
   transactions, auth cookies, and live cache invalidation are not exercised here.
3. **Coverage unmeasured** (§6) — no provider installed.
4. **Pre-existing failures** (§5): 6 DB ECONNREFUSED + 1 CSRF scanner gap + 2
   typecheck errors in `scripts/generate-endpoint-inventory.ts`. None reference
   Phase 1 modules.
5. **Systems B/C `validate` ignores client `mode/skipInvalid`** by design (server
   policy); System A honors them. Intentional.
6. **Export links** render only when the server returns them; current commit
   responses do not include export artifacts, so Results shows none (not fabricated).

---

## 10. Git commits created (this track)

| Commit | Description |
|---|---|
| `991ebbe65` | fix: wizard uses canonical CSV parser; fix RFC-4180 escaped-quote handling |
| `e5edba520` | feat: reusable seven-stage import wizard (orchestrator + shared stages) — **broken, repaired by ↓** |
| `251b52817` | fix: add missing import-wizard dependency closure (repair broken e5edba520) |

(Prior related commits in this session: `28f9dc2fa` error codes, `f1d8f5778` read-only
history, `c3b9174cd` history gaps.)

**Excluded concurrent changes:** the concurrent agent's `steps/`, `Stepper.tsx`,
`IssuesTable.tsx`, `ui-utils.tsx`, `academic-config/` pages, and
`packages/admin-console-kit/manifest/ia.json` were **not** committed by this track.

---

## 11. Prohibited-operations confirmation

Confirmed **NOT** performed: no CEJOS/Next.js server start, no Docker/Colima, no
workers/background services, no infrastructure containers, no production API calls,
no production data modification, no destructive migrations, no real academic
imports. All verification used static source analysis, existing offline tests
(vitest/jest with mocked endpoints), and typecheck/lint.

---

## 12. Task status taxonomy

| Task | Status |
|---|---|
| Contract verification (Phase A) | executed + verified (source-cited) |
| Canonical parser fix | implemented + tested (RED→GREEN, 6/6) |
| Lifecycle adapters + state machine | implemented + offline-tested (committed in closure repair) |
| Orchestrator + 8 shared stage components | implemented + statically verified (tsc/eslint clean) |
| Lifecycle integration tests | tested (9/9, mocked endpoints) |
| Broken-commit repair | executed + verified (HEAD closure missing=0) |
| Full unit regression | executed (1708/1720; failures environmental/pre-existing) |
| Coverage | blocked (no provider; not fabricated) |
| Live E2E / real DB / real cache invalidation | runtime-unverified (restriction) |
| Concurrent-track reconciliation | blocked — needs human decision (§9.1) |

# Phase Verification Ledger — Phase 1 Import UX Foundation (PHASE-001)

**Date:** 2026-12-27 · **Branch:** `main` · **Baseline HEAD:** `360d2acda`
**Verifier mode:** SELF_VERIFIED + independent code-reviewer subagent (ses_d48f0ede3ffeIxTo3zzNMOwbWs)
**Spec:** `/Users/akarsh/.opencode/plan/phase1_import_ux_foundation.md`

> Persistent ledger for the Phase-Verification lifecycle. Earlier evidence
> (`docs/releases/1.0.0/phase1-import-ux-shared-wizard.tdd.md`, and the concurrent
> agent's `phase1-import-ux.tdd.md`) is preserved and not rewritten.

---

## Requirement ledger (atomic, individually verifiable)

| ID | Criterion | Classification | Evidence |
|---|---|---|---|
| PHASE-001 | Separate lifecycle adapters (System A payload no-batch; B/C batchCode-only) | VERIFIED_EXISTING | `AcademicConfigAdapter.ts` (payload, no batchCode); `RowImportAdapter.ts` commit `{batchCode}` only |
| PHASE-002 | Seven-stage state machine; results gated on successful commit | VERIFIED_EXISTING | `importWizardState.ts:199-201` (results requires `commit.ok`); COMMIT_FAILED stays on confirm (`:134-136`) |
| PHASE-003 | Single canonical parser (`src/lib/csv-parse.ts`), no second parser | VERIFIED_EXISTING | `RowImportAdapter.ts:14,85` imports/awaits canonical `parseCsv`; local splitter removed |
| PHASE-004 | Server re-validates before commit; no client-side domain validation as source of truth | VERIFIED_EXISTING | adapters only encode request/response; server routes own validation (source-verified) |
| PHASE-005 | No localStorage/sessionStorage of CSV/payload/batch/PII | VERIFIED_EXISTING | grep: no non-comment usage in wizard code |
| PHASE-006 | Frontend never calls invalidateCatalogCache; commit never probed for status | VERIFIED_EXISTING | grep: wizard frontend clean; adapters POST-only (no GET) |
| PHASE-007 | ERROR rows never reach a write via frontend (commit carries no rows) | VERIFIED_EXISTING | lifecycle test (g): commit body = `{batchCode}` only |
| PHASE-008 | Existing importers/commit routes behavior preserved | VERIFIED_EXISTING | session commits touched no commit-route/importer files |
| PHASE-009 | No new API routes/migrations/roles by Phase 1 work | VERIFIED_EXISTING | only API addition session-wide = read-only `imports/history` (#4, not Phase 1) |
| PHASE-010 | RFC-4180 escaped-quote correctness in canonical parser | VERIFIED_EXISTING | `csv-parse.ts:43-45`; RED→GREEN test `import-wizard-csv.test.ts` |
| PHASE-011 | Broken-commit repair (HEAD buildable) | VERIFIED_EXISTING | `git cat-file -e HEAD:` closure missing=0; typecheck 0 new errors |
| PHASE-012 | Coverage instrumented | BLOCKED | no `@vitest/coverage-v8` provider installed; not fabricated |
| PHASE-013 | Live E2E / real DB / real cache invalidation | BLOCKED | server/DB start forbidden by operational restriction |
| PHASE-014 | Concurrent-track reconciliation | BLOCKED | human decision required (two parallel wizard UIs) |

---

## Baseline record

- Branch `main`, HEAD `360d2acda` at audit start.
- Session commits under audit: `991ebbe65` (parser), `e5edba520` (wizard, broken),
  `251b52817` (closure repair), plus prior `c3b9174cd`/`f1d8f5778` (#4 history).
- Working tree: concurrent agent's untracked parallel files
  (`steps/`, `Stepper.tsx`, `IssuesTable.tsx`, `ui-utils.tsx`,
  `academic-config/`, `phase1-import-ux.tdd.md`) — NOT committed, NOT touched.
- Known pre-existing failures (not Phase 1): 6 DB ECONNREFUSED
  (`staff-operations-*`), 1 CSRF scanner gap, 2 typecheck errors
  (`scripts/generate-endpoint-inventory.ts`).

## Overwrite / regression detection

- `git diff HEAD` on shared deps (`shared/types.ts`, `importWizardState.ts`,
  `mapping.ts`) → empty (unmodified since commit).
- Concurrent agent's `RowImportAdapter` `opts→_opts` tidy was already captured in
  repair commit `251b52817`; working-tree diff now empty.
- No deleted routes/exports/columns/tests by session commits.
- History route confirmed GET-only (read-only).

## Test execution (re-run independently during audit)

```
npx vitest run tests/unit/import-wizard-core.test.ts \
  tests/unit/import-wizard-csv.test.ts \
  tests/unit/import-wizard-lifecycle.test.ts
  → Test Files 3 passed · Tests 41 passed

npx tsc --noEmit → 2 errors (both pre-existing, scripts/generate-endpoint-inventory.ts);
                   0 in any Phase 1 file.
```

## Independent review

- code-reviewer subagent ses_d48f0ede3ffeIxTo3zzNMOwbWs (read-only) — verdict pending.

## Remaining limitations

- Coverage unmeasured (no provider; PHASE-012 BLOCKED).
- Runtime-unverified (PHASE-013 BLOCKED by restriction).
- Concurrent-track collision needs human decision (PHASE-014 BLOCKED).

## Final decision

PENDING independent verification verdict.

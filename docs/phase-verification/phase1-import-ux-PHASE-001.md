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

- code-reviewer subagent ses_d48f0ede3ffeIxTo3zzNMOwbWs (read-only).
- **Verdict: DEFECT_FOUND** — no CRITICAL/HIGH; all nine P1 criteria pass with
  executed evidence (41/41 dirty-tree; 51/51 in a detached-HEAD worktree incl.
  role regression). Findings:
  1. [scope wording] new `GET /api/admin/imports/history` route vs P1-09's literal
     "no new API routes" — **DISPOSITION: not a Phase 1 defect.** That route is
     from the separately-approved #4 read-only-history task (commit f1d8f5778),
     not Phase 1. Ledger corrected; P1-09 re-scoped to "Phase 1 work adds no API
     routes/migrations/roles" (true).
  2. [LOW] eslint `no-explicit-any` warnings (6) on loosely-typed server JSON —
     pre-existing style, not errors; left as-is (no behavior risk).
  3. [LOW — REPAIRED] `splitQuotedLine` duplicated the canonical parser's
     quote/escape logic → drift risk. **REPAIR commit 50aae06a2:** exported
     `splitCsvLine` from `src/lib/csv-parse.ts`; `adapters/csv.ts` now imports it;
     duplicate removed. One quote-handling implementation. Non-vacuity proven
     (neutralizing the shared line → 4 parser tests fail; restored → 6/6).
  4. [INFO] shared-parser RFC-4180 fix affects `admin/events` consumer —
     correctness improvement with RED-test coverage; documented, no action.

## Closed-loop repair

- AUDIT → DEFECT_FOUND (Defect 3, LOW) → root cause: duplicated splitter →
  REPAIR (50aae06a2, share canonical `splitCsvLine`) → targeted test (csv 6/6) →
  regression (wizard 55/55, typecheck 0 new, lint clean) → recheck P1-03 (pass,
  single source of truth).
- Defects 1/2/4: no code repair required (scope-wording / pre-existing style /
  documented INFO).

## Remaining limitations

- Coverage unmeasured (no provider; PHASE-012 BLOCKED).
- Runtime-unverified (PHASE-013 BLOCKED by restriction).
- Concurrent-track collision needs human decision (PHASE-014 BLOCKED).
- 6 eslint `no-explicit-any` warnings on adapter JSON typing (pre-existing style).

## Final decision

**BLOCKED** — cannot mark COMPLETED.

Rationale: all eleven safely-verifiable mandatory criteria (PHASE-001..011) are
VERIFIED_EXISTING with executed evidence, and the independent review found no
CRITICAL/HIGH defect (verdict DEFECT_FOUND driven by a scope-wording item plus
fix-forward LOW/INFO items, the one actionable code defect now repaired in
50aae06a2). However, three mandatory-adjacent items remain BLOCKED by external
dependencies and cannot be closed by code:
- PHASE-012 (instrumented coverage) — no coverage provider installed.
- PHASE-013 (live E2E / real DB / real cache invalidation) — server/DB start is
  forbidden by the operational restriction.
- PHASE-014 (concurrent-track reconciliation) — two parallel wizard UIs exist;
  needs a human decision.

Independent verification **was performed** (verdict DEFECT_FOUND; the one
actionable code defect repaired and re-verified). The phase is functionally
complete and approvable on its nine P1 criteria, but is reported BLOCKED rather
than COMPLETED because the coverage and runtime criteria lack evidence and the
track-collision decision is outstanding.

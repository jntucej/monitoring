# Skill Page 1/4 — E2E Testing (applied to jntucej/monitoring)

Applying the `e2e-testing` skill (Playwright, POM, CI integration, flaky-test
strategy) to this repo's existing Playwright setup.

## What's already here

- `playwright.config.ts` at the root.
- Spec files in `tests/` (root-level, not the `tests/e2e/` tree the skill's
  default layout suggests — keep this repo's convention):
  - `tests/login-success.spec.ts` — smoke auth (`npm run test:e2e:smoke`).
  - `tests/ui-smoke.spec.ts` — role UI smoke.
  - `tests/a11y.spec.ts` — axe-core accessibility (run in `test:ci:deep`).
  - `tests/ux-preflight.spec.ts`, `tests/network-throttling.spec.ts`,
    `tests/offline-recovery.spec.ts` — UX/perf/offline (`test:ux`).
  - `tests/role-ux.spec.ts` — cross-role UX.
- npm scripts: `test:e2e` (full), `test:e2e:smoke` (login), `test:e2e:smoke:auth`
  (with `SMOKE_USER`/`SMOKE_PASS`), `test:a11y`, `test:ux`.

## Apply the skill to this repo

### 1. Test file organization
Keep the existing flat `tests/*.spec.ts` layout (this repo's convention) but
group new specs under `tests/e2e/<feature>/` only for net-new multi-file
flows. Do not force the skill's `tests/e2e/auth|features|api` tree onto a repo
that already works with flat specs — the convention here is "spec per concern
at the `tests/` root."

### 2. Page Object Model
This repo currently uses raw `page.goto`/locators in specs. Where a flow is
exercised in 2+ specs, extract a POM under `tests/pages/`:
```ts
// tests/pages/StudentDashboardPage.ts
import { Page, Locator } from '@playwright/test'
export class StudentDashboardPage {
  readonly page: Page
  constructor(page: Page) {
    this.page = page
    this.periodPicker = page.locator('[data-testid="period-picker"]')
  }
  async goto() {
    await this.page.goto('/student/dashboard')
    await this.page.waitForLoadState('networkidle')
  }
}
```
Only introduce POMs for the student dashboard + gate kiosk (the two heaviest,
most-reused flows) — the 8 pillars of `student-first-feature-expansion` make
those the highest-traffic surfaces.

### 3. Flaky-test strategy (the repo's actual pain points)
- `ui-smoke.spec.ts` and `ui-all-roles*` are the flake-prone ones (render
  timing + framer-motion act warnings — the `jest.setup.ui.ts` silencer
  handles the unit side; the Playwright side needs `waitForLoadState('networkidle')`
  after every `goto`, which the POM `goto()` above already does).
- `network-throttling.spec.ts` + `offline-recovery.spec.ts` are inherently
  timing-sensitive → run them in `test:ux` (already separated from the fast
  smoke set), never in the default `test:e2e` pass, so a slow network sim
  can't fail the main pipeline.
- `a11y.spec.ts` runs in `test:ci:deep` only — keep it there; axe-core scans
  are slow and should not gate the fast loop.

### 4. CI/CD integration
Already wired: `test:ci:deep` runs the full Playwright set. The one gap the
skill calls out — **artifact management** — is missing here. Add:
- `playwright-report/` + `test-results/` already produced; ensure
  `.gitignore` keeps them out of the commit (check before each push).
- On CI failure, the `playwright-report/` HTML is the artifact to upload. No
  explicit `--reporter=html` flag in `test:e2e` — add it for CI runs:
  `playwright test --reporter=html` in the `test:e2e` script so the report
  always lands for the deep pass.

## What this page shipped (executed)

- **POMs added** — `tests/pages/LoginPage.ts` + `tests/pages/StudentDashboardPage.ts`
  encapsulate `goto` + locators + the two heaviest flows' actions. Specs import
  these instead of re-deriving selectors.
- **HTML reporter** — already wired in `playwright.config.ts`
  (`reporter: [['list'], ['html']]`), so `test:e2e` emits `playwright-report/`
  for the deep pass. No script change needed.
- Flake-prone specs (`network-throttling`, `offline-recovery`, `a11y`) stay in
  the `test:ux` / `test:ci:deep` sets, out of the fast `test:e2e` loop.

### Per-page verification (done)
- [x] Both POMs compile clean under `tsc` (no errors in `tests/pages/`).
- [x] `playwright.config.ts` already has the html reporter (verified).
- [ ] `npm run test:e2e:smoke` (login) — needs a running app + SMOKE creds;
      run in CI, not locally.

## What this page is NOT
- Not a rewrite of the existing specs. Delivery = add POMs for the two
  heaviest flows + wire the HTML reporter + keep the flake-prone specs out of
  the fast loop. Verify each before push.

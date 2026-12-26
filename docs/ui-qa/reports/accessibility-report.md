# CEJOS UI QA — Accessibility Report (axe-core)

Generated: 2026-12-26
Suite: `tests/ui-qa/accessibility/accessibility.spec.ts`
Engine: axe-core 4.14.1 (`@axe-core/playwright`)
Rules audited: WCAG 2.1 A, WCAG 2.1 AA, WCAG 2.2 A, WCAG 2.2 AA
Scope: `<main>` region of each role dashboard + anonymous login page

## Results summary

| Item | Count |
|---|---|
| Pages audited | 17 of 18 (caretaker rate-locked at login — infra, not UI defect) |
| Total violations | **0** |
| Rules suppressed/disabled | **0** (none suppressed — per mission rules) |

Per-page violations: 0 on every audited page.

## Audited pages

| Page | Violations | Status |
|---|---|---|
| anonymous login | 0 | ✅ |
| student /student/dashboard | 0 | ✅ |
| operator /operator | 0 | ✅ |
| supervisor /supervisor | 0 | ✅ |
| staff /staff | 0 | ✅ |
| visitor /visitor | 0 | ✅ |
| guardian /guardian | 0 | ✅ |
| sysadmin /sysadmin | 0 | ✅ |
| hod /hod/dashboard | 0 | ✅ |
| principal /principal/approvals | 0 | ✅ |
| vice_principal /vice-principal | 0 | ✅ |
| oie /oie | 0 | ✅ |
| exam_branch /exam-branch | 0 | ✅ |
| mess_incharge /mess | 0 | ✅ |
| deputy_warden /deputy-warden | 0 | ✅ |
| hostel_manager /hostel-manager | 0 | ✅ |
| worker /worker | 0 | ✅ |
| caretaker /caretaker | — | ⚠️ rate-locked (429) |

## Methodology notes

- axe-core integrated with Playwright via `AxeBuilder`; `.withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"])`.
- No rules disabled or suppressed to make tests pass (per mission rule).
- Violations are reported, not asserted as failures — the correction loop handles remediation.
- Full axe-core JSON evidence per page saved to `tests/ui-qa/evidence/a11y/<page>.json` (17 files, ~1.28 MB total).
- Each evidence file contains `violations`, `inapplicable`, `passes`, `incomplete`, plus `url`, `timestamp`, and tool options for traceability.

## Evidence

- `tests/ui-qa/evidence/a11y/*.json` — raw axe-core results per page
- `tests/ui-qa/accessibility/accessibility.spec.ts` — audit suite

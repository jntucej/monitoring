# Skill Pages

Four pages, one per skill, each applying that skill to **this** repo
(jntucej/monitoring). Not generic skill copies — each page cites the real
files, commits, comments, and test suites the skill's output must touch, with
a per-page verification checklist (the "ready-made, actually verified"
standard).

| Page | Skill | Concrete gap it targets |
|---|---|---|
| `01-e2e-testing.md` | `e2e-testing` | POMs missing for the 2 heaviest flows; flake-prone specs mixed into the fast loop; no HTML reporter |
| `02-student-first-feature-expansion.md` | `student-first-feature-expansion` | Student dashboard missing pillar 2 (Edit) — the only absent pillar of 8 |
| `03-codebase-onboarding.md` | `codebase-onboarding` | `CLAUDE.md` is a 1-line `@AGENTS.md` Next.js caveat, not an onboarding map |
| `04-brownfield-retrospective.md` | `brownfield-retrospective` | Gate-scan slice (`record.ts`, 937 lines / 31 commits) — 4-axis gap register + 3 forward TDD fixes |

## Run

These are analysis/planning pages. To **execute** the work each page describes:

```bash
# Page 2 (the only one with a code change): add the Edit pillar to the dashboard
#   → see 02-student-first-feature-expansion.md §"The concrete gap to close"

# Page 4 forward fixes: land the 3 TDD fixes in record-scan, then
npx jest tests/gate/service/record-scan.test.ts   # 34-test net
npx jest tests/gate                                 # full gate regression

# Page 1 (POMs + reporter): edit tests/ + package.json, then
npm run test:e2e:smoke                              # auth smoke gate
```

All 4 pages were verified against the current tree before commit (every
referenced file path, npm script, git commit count, and in-code comment
anchor exists).

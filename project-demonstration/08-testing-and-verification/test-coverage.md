# Test Coverage

## Test Suites Discovered
| Suite | Location | Framework |
|-------|----------|-----------|
| Unit | `tests/`, `src/**/*.test.ts` | vitest |
| E2E | `tests/*.spec.ts` | playwright |
| Visual | `tests/ui-all-roles*.spec.ts` | playwright |
| System | `scripts/run_system_tests.ts` | tsx |

## Run Commands
```bash
npm run test:e2e:smoke         # login smoke
npm run test:ui              # all-roles verification
npm run test:unit            # system tests
```

## Coverage Approach
- 80%+ target for new code (per TDD workflow skill)
- CI gate: `npm run test:ci` (check-no-mock, typecheck, security, etc.)

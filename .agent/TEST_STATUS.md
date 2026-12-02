# Gate Monitor — Test Status

| SUITE | STATUS | LAST RUN | EVIDENCE |
|-------|--------|----------|----------|
| cargo fmt (rust) | PASS | U0 | clean |
| cargo clippy (rust) | PASS | U0 | 0 warnings |
| cargo build (rust) | PASS | U0 | 5 crates + gate-core bin |
| cargo test (rust) | PASS | U0 | 13 passed, 0 failed |
| npm typecheck (ts) | PASS | U0 | green baseline, no regression |
| npm test:ci (full battery) | NOT RUN | - | - |
| RBAC security tests | IN PROGRESS | U2 | gate-rbac policy tests present (4); security suite pending |
| API contract parity | NOT STARTED | U10 | - |

## Baseline policy
- Before first commit of a unit, run the suites relevant to the files changed.
- For greenfield Rust: build+fmt+clippy+test must pass before "IMPLEMENTED".
- Never weaken a test to make a migration pass (rule 16).

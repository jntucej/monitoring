# Known Defects

| ID | Severity | Description | Status |
|----|----------|-------------|--------|
| D-001 | Medium | Dev bcryptjs degradation causes live-login blocker (fixed by verifyPassword re-hash fallback) | FIXED (b38cfded) |
| D-002 | Medium | Build OOM on macOS default heap (~3.5GB); workaround NODE_OPTIONS=--max-old-space-size=4096 | Workaround documented |
| D-003 | Low | LiveMusterGauge initially synthesized groups; fixed with ?expand=groups | FIXED (ffee4a77) |
| D-004 | Low | evaluateCandidate was orphaned (never invoked); fixed with evaluateFaceTime + cron | FIXED (eef90faa, 60ddeb61) |

## Open Items
- catalog_face_time_policies must have STUDENT/FACULTY/STAFF/WORKER/OPERATOR rows; verify before cron schedule.

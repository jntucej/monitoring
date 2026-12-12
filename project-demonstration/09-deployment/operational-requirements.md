# Operational Requirements

## Staffing
| Role | Responsibility | Shift |
|------|----------------|-------|
| Supervisor | Gate operations, guard coverage, muster | 24/7 |
| Operator | Terminal check-in, visitor pass | 24/7 |
| HOD | Department anomalies, attendance | Business hours |
| Principal/VP | Escalation, muster authority | On-call |
| Sysadmin | Infrastructure, catalog, RLS | Business hours + on-call |

## Runbooks
- `RUNBOOK.md` — general operations
- `RUNBOOK-DR.md` — disaster recovery

## SLA Targets (from catalog)
- ON_CAMPUS_BUNKING: 120 min (FACULTY_ADVISOR → HOD → VP)
- PROXY_RISK: 240 min (SUBJECT_FACULTY → HOD → OIE)
- LATE_CHECKIN: 60 min (HOD → SUPERVISOR → ADMIN → VP)
- UNCOVERED_GATE_POST: immediate (SUPERVISOR)
- TERMINAL_OFFLINE: 5 min (SUPERVISOR → SYSADMIN)

## Backup
- PostgreSQL: daily pg_dump + PITR
- Redis: RDB + AOF (catalog rebuildable from policy_versions)
- Application: container image versioned

## Capacity
- 200 routes → ~500 MB bundle (gzipped)
- 200 APIs → <100ms p95 (local)
- 5000 concurrent users → ~2 GB RSS (worker separate)

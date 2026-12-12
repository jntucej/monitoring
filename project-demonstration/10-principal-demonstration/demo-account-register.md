# Demo Account Register

## Test Accounts (passwords in `.env.local` — NOT documented here)

| Role | Username | Purpose | Route |
|------|----------|---------|-------|
| principal | principal | Top authority, muster, escalation | /principal |
| admin | admin | Institution admin, all modules | /admin |
| vice_principal | vice_principal | Escalated anomalies, movements | /vice-principal |
| hod | hod | Department scope | /hod |
| supervisor | supervisor | Gate ops, muster | /supervisor |
| sysadmin | sysadmin | Diagnostics, topology | /sysadmin |
| operator | operator | Terminal check-in | /operator |
| student | student | Student self-service | /student |
| faculty | faculty | Faculty dashboard | /faculty |

## Synthetic Data Requirements
- 50+ face-time ledger rows (today's date)
- 5 open anomalies (mix of types)
- 1 active muster event (with 20+ roll entries)
- 3 terminal heartbeats (ONLINE, DEGRADED, OFFLINE)
- 10 visitor records (various statuses)
- 20 worker shift assignments

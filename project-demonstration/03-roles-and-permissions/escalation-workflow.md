# Escalation Workflow

## Anomaly Escalation Chains (from catalog reconciliationDeadlineRules)

- ON_CAMPUS_BUNKING: FACULTY_ADVISOR → HOD → VICE_PRINCIPAL (120 min SLA)
- PROXY_RISK: SUBJECT_FACULTY → HOD → OIE (240 min SLA)
- LATE_CHECKIN: HOD → SUPERVISOR → ADMIN → VICE_PRINCIPAL (60 min SLA)
- UNCOVERED_GATE_POST: SUPERVISOR → ADMIN
- TERMINAL_OFFLINE: SUPERVISOR → SYSADMIN

## Mechanism
1. Flag raised in presence_reconciliation_flags (OPEN, assigned_role set).
2. deadline_watches row created with due_at = slaMinutes.
3. Silence-ticker cron (1-min) sweeps overdue watches → BREACHED + DEADLINE_BREACHED outbox event.
4. Action APIs (RESOLVE/AUTO_HEAL/FORWARD/DISMISS) close the loop with audit entry.

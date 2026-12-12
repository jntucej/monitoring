# Database Architecture

## Core Tables (migrations 003, 004, 005 + master reliability)

| Table | Purpose | Key Columns |
|-------|---------|-------------|
| `daily_face_time_ledger` | One row per person per day | person_id, ledger_date, first_in_at, last_out_at, net_face_time_mins, compliance_state, current_presence_state, is_categorized |
| `presence_reconciliation_flags` | Anomalies (bunking, proxy, late, etc.) | person_id, anomaly_type, severity, status, assigned_role, evidence_json |
| `muster_events` | Emergency muster/liftdown | scope_type, scope_ref, initiated_by, total_present_snapshot, safe_count, needs_assistance_count |
| `muster_roll_entries` | Per-person muster snapshot | muster_id, person_id, is_categorized, taxonomy_snapshot, status (UNACCOUNTED/SAFE/NEEDS_ASSISTANCE) |
| `terminal_heartbeats` | H0201 terminal uptime | device_id, gate_id, last_seen_at, status |
| `deadline_watches` | SLA deadlines for anomalies | watch_type, entity_id, assigned_role, due_at, status |
| `domain_outbox` | Event relay | event_type, payload, status (PENDING/SENT/FAILED) |
| `audit_trail` | Immutable action log | actor_id, actor_role, action_key, is_noted_audit, payload_snapshot |
| `processed_events` | Idempotency | event_key, processed_at |
| `catalog_face_time_policies` | Face-time thresholds (catalog) | candidateType, expectedDailyMins, arrivalCutoffTime, graceMins, etc. |
| `policy_versions` | Policy management | policy_domain, config_payload, status (ACTIVE/ROLLED_BACK) |

## Indexes
- `idx_dft_person_date` (person_id, ledger_date)
- `idx_dft_dept` (department_code, ledger_date)
- `idx_flags_status` (status, flag_date)
- `idx_muster_events_active` (status, started_at)
- `idx_muster_entries_muster` (muster_id, status)
- `idx_deadline_watches_open` (status, due_at)
- `idx_domain_outbox_status` (status)

## RLS
All tables: `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`
Policies defined per-table; API layer enforces scoping.

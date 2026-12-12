# Database Dictionary

## Key Entities

### People
- `users` (id, email, full_name, role, status, unique_id)
- `student_details` (user_id, department, year, section, regulation)
- `employee_details` (user_id, designation, department_id)

### Presence & Face Time
- `daily_face_time_ledger` (one row per person per day — first_in_at, last_out_at, net_face_time_mins, compliance_state, current_presence_state, is_categorized, resolved_taxonomy_path)
- `presence_reconciliation_flags` (anomalies — ON_CAMPUS_BUNKING, PROXY_RISK, LATE_CHECKIN, SHORT_SHIFT, UNCOVERED_POST, UNMATCHED_PUNCH, UNCATEGORIZED_ACTIVE_PUNCH, IMPOSSIBLE_TRAVEL, TAILGATING_UNMATCHED, CURFEW_OVERDUE, VISITOR_OVERSTAY, UNCOVERED_GATE_POST, TERMINAL_OFFLINE)
- `guard_post_coverage_logs` (scheduled vs actual guard check-ins)

### Emergency Muster
- `muster_events` (scope_type, scope_ref, initiated_by, reason, status, total_present_snapshot, safe_count, needs_assistance_count)
- `muster_roll_entries` (muster_id, person_id, is_categorized, taxonomy_snapshot, status, assembly_point, checked_by, checked_at)

### Infrastructure
- `terminal_heartbeats` (device_id, gate_id, last_seen_at, status, offline_buffer_depth)
- `campus_topology` (node_type, node_key, parent_id, config)
- `gate_logs` / `movement_logs` (gate punches)

### Kernel
- `processed_events` (idempotency_key, event_type, payload, processed_at)
- `domain_outbox` (event_type, payload, status, attempts, created_at)
- `deadline_watches` (watch_type, entity_id, assigned_role, due_at, status)
- `audit_trail` (actor_id, actor_role, action_key, is_noted_audit, payload_snapshot)

### Catalog
- `catalog_face_time_policies` (record JSONB — candidateType, expectedDailyMins, arrivalCutoffTime, graceMins, etc.)
- `policy_versions` (policy_domain, version_label, status, config_payload)
- `runtime_profiles` (profile_key, profile_value, rollback_value)
- `rbac_roles` (code, display_name, permissions, is_active)

## Synthetic Example
```sql
-- Daily face-time ledger row
INSERT INTO daily_face_time_ledger
  (tenant_id, person_id, candidate_type, ledger_date, first_in_at, last_out_at,
   current_presence_state, net_face_time_mins, compliance_state)
VALUES ('cej', 'uuid-123', 'STUDENT', '2026-12-12',
        '2026-12-12 08:30:00+05:30', '2026-12-12 17:00:00+05:30',
        'OFF_CAMPUS', 480, 'ON_TRACK');
```

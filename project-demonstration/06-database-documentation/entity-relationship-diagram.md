# Entity Relationship Diagram (text)

```
users (1) ── (1) student_details
users (1) ── (1) employee_details
users (1) ── (N) daily_face_time_ledger
users (1) ── (N) presence_reconciliation_flags
users (1) ── (N) muster_roll_entries
users (1) ── (N) audit_trail
users (1) ── (N) domain_outbox (via actor_id)
users (1) ── (N) deadline_watches (assigned_role → user)

muster_events (1) ── (N) muster_roll_entries
terminal_heartbeats (N) ── (1) gates (gate_id)
catalog_face_time_policies (N) ── (1) candidate_type
policy_versions (N) ── (1) tenant_id

daily_face_time_ledger (1) ── (N) presence_reconciliation_flags (per person/day)
```

## Key Relationships
- `muster_roll_entries.person_id` → `users.id` (snapshot of PRESENT people)
- `presence_reconciliation_flags.person_id` → `users.id` (anomaly owner)
- `audit_trail.actor_id` → `users.id` (who performed the action)
- `deadline_watches.entity_id` → polymorphic (anomaly id, person id, etc.)

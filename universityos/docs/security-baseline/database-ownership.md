# S0 — Database Ownership (independent, as required)
- gate_monitor (gate_postgres, supabase/postgres:17): authoritative Gate Monitor data. INTEGRATION MUST NOT TOUCH.
- autopilot_runtime (gate_postgres, same instance, scoped role autopilot_runtime_app): missions/event_outbox.
- keycloak store (gate_keycloak_postgres, postgres:16, 127.0.0.1:5433): identity.
- UniversityOS code (/root/universityos): in-memory reference implementation; no live DB deployment on this host yet.
No cross-database writes exist; all integration is via API + events.

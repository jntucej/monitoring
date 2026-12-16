-- 20271230000013_gate_app_read_set_extension.sql
-- Extension of the gate_app RLS read set for 28 new tables.
-- New tables added after 20270101000013 needed their own owner-of-record
-- migration so re-replay stays monotonic. Each policy is additive and
-- idempotent (guarded by to_regclass); re-replay is safe.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['agent_manifests', 'agent_traces', 'branch_regulation_bindings', 'chat_group_members', 'chat_groups', 'chat_message_receipts', 'chat_messages', 'class_doubt_escalations', 'confirmed_knowledge', 'daily_face_time_ledger', 'duty_instances', 'duty_shifts', 'governance_actions', 'guard_post_coverage_logs', 'hostel_buildings', 'hostel_rooms', 'import_batch_rows', 'import_batches', 'login_attempts', 'muster_events', 'muster_roll_entries', 'presence_reconciliation_flags', 'roll_format_rules', 'staff_profiles', 'submissions', 'telegram_deep_links', 'telegram_webhook_dedupe', 'terminal_heartbeats'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_gate_app_select', t);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO gate_app USING (true)', t || '_gate_app_select', t);
    END IF;
  END LOOP;
END $$;

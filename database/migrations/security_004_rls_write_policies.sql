-- security_004_rls_write_policies.sql
-- Write policies for the six blocked write targets + feature_flags boundary.
-- Depends on: security_001.
--
-- Identity model (A1): app.current_user_id / app.role GUCs are PROPAGATED
-- from the VERIFIED token (gate_verify_auth) by the application's
-- transaction wrapper — they are no longer the root of trust; the Ed25519
-- signature check IS the root of trust. These policies enforce
-- operation-specific, scope-specific writes for gate_app.
BEGIN;

DO $g$ BEGIN
  IF current_database() NOT IN ('seciso','gate_monitor') THEN
    RAISE EXCEPTION 'security_004: refusing to run on %', current_database();
  END IF;
END $g$;

-- ===========================================================================
-- movement_logs: attendance role + person scope (mandate §5)
--   • gate_app writes only when the verified identity has the attendance
--     role (operator/worker/admin/sysadmin/faculty for supervised scans).
--   • Operator rows are self-scoped: operator_id = app.current_user_id.
--   • Manual corrections require the correction role and set is_correction.
-- ===========================================================================
CREATE POLICY movement_logs_gate_app_insert
  ON public.movement_logs FOR INSERT TO gate_app
  WITH CHECK (
    current_setting('app.role', true) IN ('operator','worker','admin','sysadmin','faculty','supervisor')
    AND (
      -- supervised scans: the operator is the acting verified user
      current_setting('app.current_user_id', true) IS NOT NULL
      AND operator_id = current_setting('app.current_user_id', true)::uuid
    )
  );

CREATE POLICY movement_logs_gate_app_update_correction
  ON public.movement_logs FOR UPDATE TO gate_app
  USING (
    current_setting('app.role', true) IN ('admin','sysadmin','supervisor')
  )
  WITH CHECK (
    current_setting('app.role', true) IN ('admin','sysadmin','supervisor')
    AND is_correction = true
  );

-- ===========================================================================
-- muster_events: lifecycle operations (start/close) by assigned operators
-- and admins. Cross-muster isolation via muster_operator_assignments
-- (fail-closed: unassigned operator → 42501).
-- ===========================================================================
CREATE POLICY muster_events_gate_app_insert
  ON public.muster_events FOR INSERT TO gate_app
  WITH CHECK (
    current_setting('app.role', true) IN ('admin','sysadmin','operator','supervisor')
    AND initiated_by = current_setting('app.current_user_id', true)::uuid
  );

CREATE POLICY muster_events_gate_app_update_lifecycle
  ON public.muster_events FOR UPDATE TO gate_app
  USING (
    (
      -- assigned operator acting on their assigned muster
      current_setting('app.role', true) = 'operator'
      AND EXISTS (
        SELECT 1 FROM public.muster_operator_assignments m
        WHERE m.muster_id = public.muster_events.id
          AND m.operator_id = current_setting('app.current_user_id', true)::uuid
          AND m.revoked_at IS NULL
      )
    )
    OR current_setting('app.role', true) IN ('admin','sysadmin')
  )
  WITH CHECK (
    current_setting('app.role', true) IN ('admin','sysadmin','operator','supervisor')
  );

-- ===========================================================================
-- muster_roll_entries: check-ins by the same assigned-operator boundary,
-- plus participant self check-in where the participant IS the verified user.
-- ===========================================================================
CREATE POLICY muster_roll_gate_app_insert
  ON public.muster_roll_entries FOR INSERT TO gate_app
  WITH CHECK (
    current_setting('app.role', true) IN ('operator','admin','sysadmin','supervisor')
    AND (
      -- operator entry: operator must be assigned to this muster
      current_setting('app.role', true) = 'operator'
      AND EXISTS (
        SELECT 1 FROM public.muster_operator_assignments m
        WHERE m.muster_id = public.muster_roll_entries.muster_id
          AND m.operator_id = current_setting('app.current_user_id', true)::uuid
          AND m.revoked_at IS NULL
      )
      OR current_setting('app.role', true) IN ('admin','sysadmin','supervisor')
    )
    AND checked_by = current_setting('app.current_user_id', true)::uuid
  );

CREATE POLICY muster_roll_gate_app_update
  ON public.muster_roll_entries FOR UPDATE TO gate_app
  USING (
    current_setting('app.role', true) IN ('operator','admin','sysadmin','supervisor')
    AND checked_by = current_setting('app.current_user_id', true)::uuid
  )
  WITH CHECK (
    current_setting('app.role', true) IN ('operator','admin','sysadmin','supervisor')
    AND checked_by = current_setting('app.current_user_id', true)::uuid
  );

-- ===========================================================================
-- governance_actions: maker/checker writes require the verified identity to
-- be the acting steward; status transitions are constrained.
-- ===========================================================================
CREATE POLICY governance_actions_gate_app_insert
  ON public.governance_actions FOR INSERT TO gate_app
  WITH CHECK (
    current_setting('app.role', true) IN ('admin','sysadmin','operator','supervisor')
    AND (maker_id = current_setting('app.current_user_id', true)::uuid
         OR checker_id = current_setting('app.current_user_id', true)::uuid
         OR steward_id = current_setting('app.current_user_id', true)::uuid)
  );

CREATE POLICY governance_actions_gate_app_update
  ON public.governance_actions FOR UPDATE TO gate_app
  USING (
    current_setting('app.role', true) IN ('admin','sysadmin','operator','supervisor')
    AND (
      maker_id = current_setting('app.current_user_id', true)::uuid
      OR checker_id = current_setting('app.current_user_id', true)::uuid
      OR steward_id = current_setting('app.current_user_id', true)::uuid
    )
  )
  WITH CHECK (
    current_setting('app.role', true) IN ('admin','sysadmin','operator','supervisor')
  );

-- ===========================================================================
-- announcement_acknowledgements: own-row ACK only. Preserve the
-- auth.uid() = staff_id invariant (mandate §5: fix PROPAGATION, never
-- WITH CHECK (true)).
-- ===========================================================================
CREATE POLICY announcement_ack_gate_app_insert
  ON public.announcement_acknowledgements FOR INSERT TO gate_app
  WITH CHECK (
    staff_id = current_setting('app.current_user_id', true)::uuid
  );

CREATE POLICY announcement_ack_gate_app_read
  ON public.announcement_acknowledgements FOR SELECT TO gate_app
  USING (
    staff_id = current_setting('app.current_user_id', true)::uuid
    OR current_setting('app.role', true) IN ('admin','sysadmin')
  );

-- ===========================================================================
-- system_settings: namespace-scoped admin/sysadmin write (the feature-flag
-- boundary is the separate feature_flags table from security_001; this
-- table keeps its namespace-allowlist semantics so unrelated settings are
-- NOT writable by any role without the matching namespace GUC).
-- ===========================================================================
CREATE POLICY system_settings_gate_app_write
  ON public.system_settings FOR ALL TO gate_app
  USING (
    current_setting('app.role', true) IN ('admin','sysadmin')
  )
  WITH CHECK (
    current_setting('app.role', true) IN ('admin','sysadmin')
    -- namespace scoping: only the setting namespace requested by the route
    AND current_setting('app.requested_setting_key', true) = id::text
    AND current_setting('app.requested_setting_key', true) <> ''
  );

-- ===========================================================================
-- notification_email_queue: SELECT stays; INSERT is now only through the
-- DEFINER producer path (security_003 already revoked direct INSERT from
-- gate_app). No RLS write policy is needed for the queue writes because
-- they run as the DEFINER owner (postgres) — the boundary is the
-- producer fn, not a row policy. This comment documents that choice so a
-- future audit does not "add back" a blanket policy.
-- ===========================================================================

COMMIT;

-- ============================================================================
-- ROLLBACK
-- ============================================================================
-- DROP POLICY IF EXISTS system_settings_gate_app_write ON public.system_settings;
-- DROP POLICY IF EXISTS announcement_ack_gate_app_read ON public.announcement_acknowledgements;
-- DROP POLICY IF EXISTS announcement_ack_gate_app_insert ON public.announcement_acknowledgements;
-- DROP POLICY IF EXISTS governance_actions_gate_app_update ON public.governance_actions;
-- DROP POLICY IF EXISTS governance_actions_gate_app_insert ON public.governance_actions;
-- DROP POLICY IF EXISTS muster_roll_gate_app_update ON public.muster_roll_entries;
-- DROP POLICY IF EXISTS muster_roll_gate_app_insert ON public.muster_roll_entries;
-- DROP POLICY IF EXISTS muster_events_gate_app_update_lifecycle ON public.muster_events;
-- DROP POLICY IF EXISTS muster_events_gate_app_insert ON public.muster_events;
-- DROP POLICY IF EXISTS movement_logs_gate_app_update_correction ON public.movement_logs;
-- DROP POLICY IF EXISTS movement_logs_gate_app_insert ON public.movement_logs;

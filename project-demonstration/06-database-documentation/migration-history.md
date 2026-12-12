# Migration History

| File | Description | Source |
|------|-------------|--------|
| 20260101000000_baseline_extensions.sql | CREATE EXTENSION IF NOT EXISTS pgcrypto; | database/migrations |
| 20260101000001_baseline_helper_functions.sql | SET check_function_bodies = off; | database/migrations |
| 20260101000002_baseline_domain_functions.sql | SET check_function_bodies = off; | database/migrations |
| 20260101000003_baseline_trigger_functions.sql | SET check_function_bodies = off; | database/migrations |
| 20260101000004_baseline_triggers.sql | SET check_function_bodies = off; | database/migrations |
| 20260101000005_baseline_views.sql | SET check_function_bodies = off; | database/migrations |
| 20260916000000_security_rls_and_function_hardening.sql | -- ============================================================================ | database/migrations |
| 20261007000000_mobile_enrollment.sql | -- ============================================================================ | database/migrations |
| 20261007000001_sso_state.sql | -- ============================================================================ | database/migrations |
| 20261007000002_two_factor_and_challenges.sql | -- ============================================================================ | database/migrations |
| 20261007000003_pin_login_lockout_and_seed_invalidation.sql | -- ============================================================================ | database/migrations |
| 20261008000000_student_registers_and_exit_flows.sql | -- ============================================================================ | database/migrations |
| 20261008000001_security_remediation_audit.sql | -- ============================================================================ | database/migrations |
| 20261009000000_permission_workflow_additions.sql | -- ============================================================================ | database/migrations |
| 20261010000000_role_registry.sql | -- ============================================================================ | database/migrations |
| 20261010000001_default_reasons_seed.sql | -- Seed default reasons per workflow | database/migrations |
| 20261010000003_create_api_metrics.sql | CREATE TABLE IF NOT EXISTS api_metrics ( | database/migrations |
| 20261010120000_create_app_role.sql | -- 20261010120000_create_app_role.sql | database/migrations |
| 20261011000002_sentinel_gate_and_trigger_fix.sql | -- database/migrations/20261011000002_sentinel_gate_and_trigger_fix.sql | database/migrations |
| 20261011000006_gate_passes_expired_status.sql | -- database/migrations/20261011000006_gate_passes_expired_status.sql | database/migrations |
| 20261011000025_audit_action_widen.sql | -- Widen action column and add known action constraint | database/migrations |
| 20261011000035_permission_state_machine.sql | -- database/migrations/20261011000035_permission_state_machine.sql | database/migrations |
| 20261011000036_sustainability_metric_date_unique.sql | -- database/migrations/20261011000036_sustainability_metric_date_unique.sql | database/migrations |
| 20261011000039_sessions_cleanup_indexes.sql | -- database/migrations/20261011000039_sessions_cleanup_indexes.sql | database/migrations |
| 20261011000040_audit_recursion_guard.sql | -- database/migrations/20261011000040_audit_recursion_guard.sql | database/migrations |
| 20261011160054_student_dashboard_init.sql | -- ============================================================================ | database/migrations |
| 20261011214459_add_exam_superintendent_role.sql | -- database/migrations/20261011214459_add_exam_superintendent_role.sql | database/migrations |
| 20261012000000_rls_and_policies_for_predictions.sql | -- ============================================================================ | database/migrations |
| 20261012000009_unified_reconciliation.sql | -- database/migrations/20261012000009_unified_reconciliation.sql | database/migrations |
| 20261012181951_ticket_indexes.sql | -- ============================================================================ | database/migrations |
| 20261013000000_campus_retention.sql | -- ============================================================================ | database/migrations |
| 20261013000100_harden_scan_and_user_functions.sql | -- database/migrations/20261013000000_harden_scan_and_user_functions.sql | database/migrations |
| 20261014000002_add_session_version_to_users.sql | -- Add session_version column to users table for session invalidation | database/migrations |
| 20261014000003_audit_tsv_and_actions.sql | -- Migration: 20261014000000_audit_tsv_and_actions.sql | database/migrations |
| 20261014000004_ensure_bypass_rls_for_app_role.sql | -- database/migrations/20261014000001_ensure_bypass_rls_for_app_role.sql | database/migrations |
| 20261014000005_enrollment_codes_and_user_roles.sql | -- ============================================================================ | database/migrations |
| 20261014000006_enrollment_and_roles_followup.sql | -- ============================================================================ | database/migrations |
| 20261014000007_staff_leave_branch_scoping.sql | -- Add branch/department scoping to staff_leave approvals: | database/migrations |
| 20261016000001_exam_day_state.sql | -- 20261016000001_exam_day_state.sql | database/migrations |
| 20261018000000_add_users_deleted_at.sql | ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ; | database/migrations |
| 20261018000001_update_delete_user_function.sql | -- Update user soft delete function | database/migrations |
| 20261018000002_audit_composite_indexes.sql | CREATE INDEX IF NOT EXISTS idx_audit_user_timestamp | database/migrations |
| 20261019000000_employee_details_optional_metadata.sql | -- database/migrations/20261019000000_employee_details_optional_metadata.sql | database/migrations |
| 20261020000001_fix_student_data_rls.sql | -- ═══════════════════════════════════════════════════════════════════════════ | database/migrations |
| 20261020000003_fix_users_fk_delete_rules.sql | -- database/migrations/20261020000000_fix_users_fk_delete_rules.sql | database/migrations |
| 20261020000010_consent_records_and_mfa_trigger.sql | SET lock_timeout = '5s'; | database/migrations |
| 20261021000010_harden_gate_references.sql | -- database/migrations/20261021000000_harden_gate_references.sql | database/migrations |
| 20261021000020_rate_limit_buckets.sql | BEGIN; | database/migrations |
| 20261022000000_complaints_master.sql | -- ============================================================================ | database/migrations |
| 20261022000001_complaint_taxonomy_seed.sql | -- ============================================================================ | database/migrations |
| 20261022000004_harden_rls_policies.sql | -- database/migrations/20261022000000_harden_rls_policies.sql | database/migrations |
| 20261024000000_rag_bot_voice_i18n.sql | -- Ensure base bot and knowledge base tables exist | database/migrations |
| 20261025000000_scan_nonces.sql | -- Create scan_nonces table for single-use QR token replay protection | database/migrations |
| 20261025000001_user_identity_case_indexes.sql |  | database/migrations |
| 20261025000002_kb_role_priority.sql |  | database/migrations |
| 20261026000000_dev_contact_channel.sql | -- 20261026000000_dev_contact_channel.sql | database/migrations |
| 20261026000001_permission_workflow_reconciliation.sql | -- ============================================================================ | database/migrations |
| 20261026000002_home_out_lifecycle_completion.sql | -- ============================================================================ | database/migrations |
| 20261027000000_audit_action_canonical.sql | -- ============================================================================ | database/migrations |
| 20261027000001_gates_geo_columns.sql | -- Add geo columns to gates table for BACK gate geo-check | database/migrations |
| 20261027000002_gate_ops.sql | -- Gate operations settings table initial row if missing | database/migrations |
| 20261028000000_add_dob_and_student_extra_columns.sql | -- Add date-of-birth + student detail fields that the bulk user-import writes. | database/migrations |
| 20261029000000_hardening.sql | -- ── Hardening migration for runtime envelope and critical security items ────── | database/migrations |
| 20261029000001_audit_bulk_user_import.sql | -- Add BULK_USER_IMPORT to the audit_logs action allowlist so bulk imports are | database/migrations |
| 20261029000300_api_metrics_add_user.sql | -- Add user tracking columns to api_metrics | database/migrations |
| 20261030000000_enrollment_purpose_check.sql | -- 20261030000000_enrollment_purpose_check.sql | database/migrations |
| 20261030000001_deduplicate_notifications_read_state.sql | -- 20261030000001_deduplicate_notifications_read_state.sql | database/migrations |
| 20261030000002_add_password_must_change.sql | -- 20261030000002_add_password_must_change.sql | database/migrations |
| 20261030000003_fix_schema_issues.sql | -- 20261030000003_fix_schema_issues.sql | database/migrations |
| 20261030000004_fix_remaining_schema_issues.sql | -- 20261030000004_fix_remaining_schema_issues.sql | database/migrations |
| 20261030000005_refresh_students_view.sql | -- 20261030000005_refresh_students_view.sql | database/migrations |
| 20261031000000_pin_login_attempts.sql | -- Create the pin_login_attempts rate-limit table used by the password/PIN | database/migrations |
| 20261101120000_email_queue_tracking.sql | -- Brevo email relay: extend notification_email_queue with tracking columns | database/migrations |
| 20261101160000_sms_queue_and_templates.sql | BEGIN; | database/migrations |
| 20261110000000_add_lab_access_workflow.sql | -- ============================================================================ | database/migrations |
| 20261111000000_enrollment_codes_created_by.sql | -- ============================================================================ | database/migrations |
| 20261112000000_mess_food_preference_system.sql | -- ============================================================================ | database/migrations |
| 20261112000001_mess_system_full.sql | -- 20261112000001_mess_system_full.sql | database/migrations |
| 20261112000002_gate_operator_kiosk_default.sql | -- 20261112000002_gate_operator_kiosk_default.sql | database/migrations |
| 20261112000003_mess_token_unique_and_cleanup.sql | -- ============================================================================ | database/migrations |
| 20261113000000_kb_documents_content_hash.sql |  | database/migrations |
| 20261114000000_sentinel_gate_protection.sql | -- ============================================================================ | database/migrations |
| 20261114000001_student_dashboard_tables.sql | -- ============================================================================ | database/migrations |
| 20261114000002_login_attempts_compat.sql | -- ============================================================================ | database/migrations |
| 20261114000003_users_handle_lower_index.sql | -- ============================================================================ | database/migrations |
| 20261115000000_campus_engagement.sql | -- ============================================================================ | database/migrations |
| 20261115000003_notification_priority_rank.sql | -- Single-owner notification queues (2026-11 correctness fix). | database/migrations |
| 20261115000100_user_saved_views.sql | -- ============================================================================ | database/migrations |
| 20261115000200_notification_engagement_prefs.sql | -- ============================================================================ | database/migrations |
| 20261115000300_achievement_verification.sql | -- ============================================================================ | database/migrations |
| 20261115000400_campus_communities.sql | -- ============================================================================ | database/migrations |
| 20261116000000_approver_contract_repair.sql | DO $$DECLARE  has_perms BOOLEAN;BEGIN  has_perms := EXISTS (    SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'permissions'  );  IF has_perms THEN    ALTER TABLE public.permissions DROP CONSTRAINT IF EXISTS permission_requests_workflow_type_check;    ALTER TABLE public.permissions DROP CONSTRAINT IF EXISTS permissions_workflow_type_check;    ALTER TABLE public.permissions DROP CONSTRAINT IF EXISTS permission_requests_check;    ALTER TABLE public.permissions ADD CONSTRAINT permissions_workflow_type_check      CHECK (workflow_type IN ('hostel','exam','memo','staff_leave','lab_access'));  ELSIF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'permission_requests') THEN    ALTER TABLE public.permission_requests DROP CONSTRAINT IF EXISTS permission_requests_workflow_type_check;    ALTER TABLE public.permission_requests ADD CONSTRAINT permission_requests_workflow_type_check      CHECK (workflow_type IN ('hostel','exam','memo','staff_leave','lab_access'));  END IF;END $$;DO $$BEGIN  ALTER TABLE public.custom_reasons DROP CONSTRAINT IF EXISTS custom_reasons_workflow_type_check;  ALTER TABLE public.custom_reasons ADD CONSTRAINT custom_reasons_workflow_type_check    CHECK (workflow_type IN ('hostel','exam','memo','staff_leave','lab_access'));END $$;DO $$BEGIN  ALTER TABLE public.document_templates DROP CONSTRAINT IF EXISTS document_templates_workflow_type_check;  ALTER TABLE public.document_templates ADD CONSTRAINT document_templates_workflow_type_check    CHECK (workflow_type IN ('hostel','exam','memo','staff_leave','lab_access'));END $$;-- The state machine (20261230000010) transitions into EXPIRED and DISPUTED, | database/migrations |
| 20261116000001_allow_cancel_from_approved.sql | -- Allow principal/admin to revoke (cancel) tickets that were already approved | database/migrations |
| 20261125000000_kiosk_session_hardening.sql | -- ============================================================================ | database/migrations |
| 20261125000001_warden_principal_consolidation.sql | -- ============================================================================ | database/migrations |
| 20261201000000_hostel_hierarchy_and_type_selection.sql | -- ============================================================================ | database/migrations |
| 20261201000001_fix_mfa_privileged_trigger.sql | -- database/migrations/20261201000001_fix_mfa_privileged_trigger.sql | database/migrations |
| 20261201000002_expand_student_details.sql | -- Expand student_details for bulk import of full academic + demographic data | database/migrations |
| 20261201000003_consolidate_owner_rls.sql | BEGIN; | database/migrations |
| 20261202000000_classes_and_faculty.sql | -- ============================================================================ | database/migrations |
| 20261203000000_deployments_table.sql | -- ============================================================================ | database/migrations |
| 20261203000001_seed_sustainability_metrics.sql | -- Seed a few rows into sustainability_metrics so the admin sustainability | database/migrations |
| 20261203000002_generated_reports_table.sql | -- Persist admin "generated reports" so the admin/reports page list survives | database/migrations |
| 20261204000000_mess_reviews_and_special_items.sql | -- Mess: Meal Reviews + Special-Item Interest System + Secure Event Tokens | database/migrations |
| 20261204000001_mess_review_hardening.sql | -- ============================================================================ | database/migrations |
| 20261205000000_fix_home_out_description.sql | -- Fix stale home_out description after warden→principal consolidation. | database/migrations |
| 20261215000000_fix_is_warden_hostel_manager.sql | -- 20261215000000_fix_is_warden_hostel_manager.sql | database/migrations |
| 20261215000001_hostel_scope_backfill_and_rls.sql | -- database/migrations/20261215000001_hostel_scope_backfill_and_rls.sql | database/migrations |
| 20261215000002_permissions_rls_hostel_scope.sql | BEGIN; | database/migrations |
| 20261216000000_remove_mfa_subsystem.sql | -- database/migrations/20261216000000_remove_mfa_subsystem.sql | database/migrations |
| 20261220000001_movement_logs_concurrent_scan_dedup.sql | -- P0-4 (reliability): concurrent gate scans of the same student+direction | database/migrations |
| 20261220000002_process_gate_scan_dedup_racesafe.sql | -- P0-4 (reliability): the concurrent-scan dedup gap. | database/migrations |
| 20261221000001_drop_sdetails_select_auth.sql | -- database/migrations/20261221000001_drop_sdetails_select_auth.sql | database/migrations |
| 20261221000002_fix_warden_scope_null.sql | -- database/migrations/20261221000002_fix_warden_scope_null.sql | database/migrations |
| 20261222000001_audit_logs_gate_id.sql | -- database/migrations/20261222000001_audit_logs_gate_id.sql | database/migrations |
| 20261223000001_security_hardening.sql | -- ============================================================================ | database/migrations |
| 20261223000002_config_roles_registry_view.sql | -- ============================================================================ | database/migrations |
| 20261223000003_security_hardening2.sql | -- ============================================================================ | database/migrations |
| 20261224000001_fix_is_admin_param_rename.sql | -- ============================================================================ | database/migrations |
| 20261225000001_reactivate_warden_role.sql | -- Reactivate the 'warden' role in config_roles_registry. | database/migrations |
| 20261225000002_add_warden_role_check.sql | -- Add 'warden' back to the users.role CHECK constraint. | database/migrations |
| 20261226000001_gate_claim_codes.sql | -- Supervisor gate-claim codes. | database/migrations |
| 20261226000002_fix_process_gate_scan_null_reason.sql | -- P1 fix: movement_logs.reason was declared NOT NULL with a CHECK that only | database/migrations |
| 20261226000003_gates_name_check.sql | -- P2 hardening: gates.name was only a soft NOT NULL (no non-empty CHECK), | database/migrations |
| 20261227000001_process_gate_scan_allow_supervisor.sql | -- P0-6 fix: the gate-scan RPC process_gate_scan rejects supervisors even | database/migrations |
| 20261227000002_student_derived_fields.sql | -- ============================================================================ | database/migrations |
| 20261228000000_drop_sso_subsystem.sql | -- ============================================================================ | database/migrations |
| 20261229000040_gate_passes_qr_unique.sql | -- database/migrations/20261229000040_gate_passes_qr_unique.sql | database/migrations |
| 20261229000052_complaints_visibility_gin.sql | -- database/migrations/20261229000052_complaints_visibility_gin.sql | database/migrations |
| 20261229000200_idempotency_composite_pk.sql | -- database/migrations/20261229000200_idempotency_composite_pk.sql | database/migrations |
| 20261230000010_fix_resolve_login_identifier.sql | -- database/migrations/20261230000010_fix_resolve_login_identifier.sql | database/migrations |
| 20261231000000_deception_canary_tokens.sql | -- Migration: 20261231000000_deception_canary_tokens.sql | database/migrations |
| 20261231000001_complaint_audit_actions.sql | -- ============================================================================ | database/migrations |
| 20261231000002_onboarding_progress_unique.sql | -- 20261231000002_onboarding_progress_unique.sql | database/migrations |
| 20261231000003_scan_concurrency_optimization.sql | -- Migration: 20261231000003_scan_concurrency_optimization.sql | database/migrations |
| 20261231000004_password_must_change.sql | -- 20261231000001_password_must_change.sql | database/migrations |
| 20261231000005_enforce_nobypassrls.sql | -- 20261231000005_enforce_nobypassrls.sql | database/migrations |
| 20261231000006_kiosk_default_unique_index.sql | -- Migration: 20261231000006_kiosk_default_unique_index.sql | database/migrations |
| 20261231000007_seed_college_departments.sql | -- ============================================================================ | database/migrations |
| 20261231000008_backups_checksum_column.sql | -- ============================================================================ | database/migrations |
| 20261231000009_grant_gate_app_enrollment_and_roles.sql | -- ============================================================================ | database/migrations |
| 20261231000010_grant_gate_app_enrollment_codes.sql | -- ============================================================================ | database/migrations |
| 20261231000011_ueba_baselines.sql | -- Migration: 20261231000001_ueba_baselines.sql | database/migrations |
| 20261231000012_pgaudit_role_scoping.sql | -- Migration: 20261231000002_pgaudit_role_scoping.sql | database/migrations |
| 20261231000013_add_gate_claim_codes.sql | -- ============================================================================ | database/migrations |
| 20261231000014_least_privilege_gate_app_enrollment.sql | -- ============================================================================ | database/migrations |
| 20261231000015_disable_api_metrics_rls.sql | -- Migration: 20261231000015_disable_api_metrics_rls.sql | database/migrations |
| 20270101000000_fix_permissions_status_check.sql | -- Fix R6-1: Ensure permissions_status_check allows EXPIRED and DISPUTED statuses | database/migrations |
| 20270101000001_permissions_gate_app_policy.sql | -- ============================================================================ | database/migrations |
| 20270101000002_dedupe_custom_reasons.sql | -- ============================================================================ | database/migrations |
| 20270101000003_operator_gate_assignment_audit.sql | -- Splice OPERATOR_GATE_ASSIGNED into the audit_logs_action_known check constraint. | database/migrations |
| 20270101000004_deactivate_warden_registry.sql | -- Migration: 20270101000004_deactivate_warden_registry | database/migrations |
| 20270101000005_student_rls_gate_app_select.sql | -- gate_app SELECT policies for the 3 RLS-on, zero-policy tables the student | database/migrations |
| 20270101000006_role_dash_rls_gate_app_select.sql | -- gate_app SELECT policies for the 2 remaining RLS-on, zero-policy tables | database/migrations |
| 20270101000007_rls_authenticated_policies.sql | -- database/migrations/20270101000007_rls_authenticated_policies.sql | database/migrations |
| 20270101000008_student_dash_remaining_rls_gate_app_select.sql | -- gate_app SELECT policies for the 3 remaining RLS-on tables the STUDENT | database/migrations |
| 20270101000009_permissions_gate_app_select_all.sql | -- gate_app SELECT policy for permissions. | database/migrations |
| 20270101000013_gate_app_rls_read_set_select.sql | -- 20270101000013_gate_app_rls_read_set_select.sql | database/migrations |
| 20270101000014_audit_action_canonical_owner.sql | -- 20270101000014_audit_action_canonical_owner.sql | database/migrations |
| 20270101000015_permissions_status_canonical_owner.sql | -- 20270101000015_permissions_status_canonical_owner.sql | database/migrations |
| 20270101000016_notification_queue_delivery_columns.sql | -- 20270101000016_notification_queue_delivery_columns.sql | database/migrations |
| 20270101000017_consolidate_warden_into_principal.sql | -- 20270101000017_consolidate_warden_into_principal.sql | database/migrations |
| 20270101000018_canonicalize_schema_migrations.sql | -- 20270101000018_canonicalize_schema_migrations.sql | database/migrations |
| 20270101000019_provision_missing_reference_tables.sql | -- 20270101000019_provision_missing_reference_tables.sql | database/migrations |
| 20270101000020_add_bot_lang_prompted_at.sql | -- 20270101000020_add_bot_lang_prompted_at.sql | database/migrations |
| 20270101000022_student_curfew_ack_audit_action.sql | -- 20270101000022_student_curfew_ack_audit_action.sql | database/migrations |
| 20270102000001_backfill_current_entry_type.sql | -- Backfill current_entry_type from student_type for rows where it is NULL. | database/migrations |
| 20270102000002_gate_app_announcements_write.sql | -- ============================================================================ | database/migrations |
| 20270102000003_gate_app_write_set_owner.sql | -- ============================================================================ | database/migrations |
| 20270102000004_audit_action_canonical_complete.sql | -- ============================================================================ | database/migrations |
| 20270103000001_worker_job_heartbeats.sql | CREATE TABLE IF NOT EXISTS public.worker_job_heartbeats ( | database/migrations |
| 20270103000002_long_run_indexes.sql | -- Long-run resilience indexes (month-six query performance). | database/migrations |
| 20270104000001_business_invariants.sql | -- Long-run resilience: enforce business invariants at the schema so the | database/migrations |
| 20270104000002_audit_actions_round2.sql | -- Round 2 (final, v5): full rebuild of audit_logs_action_known. | database/migrations |
| 20270105000001_operator_actions.sql | -- operator_actions: the single ledger for automation with an approval gate. | database/migrations |
| 20270105000002_audit_actions_operator.sql | BEGIN; | database/migrations |
| 20270105000003_autonomous_sre.sql | -- Autonomous SRE: observe -> predict -> decide -> act -> learn. | database/migrations |
| 20270105000004_dr_automation_controls.sql | -- Incident Response & DR: kill switches, escalation ladder, status page data. | database/migrations |
| 20270105000005_audit_actions_dr.sql | BEGIN; | database/migrations |
| 20270105000006_audit_actions_round3.sql | -- Round 3 (final): complete audit_logs_action_known. | database/migrations |
| 20270105000007_fix_auto_run_jsonb.sql | -- 20270105000007: fix expire_and_auto_run_operator_actions JSONB return | database/migrations |
| 20270106000000_audit_actions_operator_complete.sql | -- 20270106000000_audit_actions_operator_complete.sql | database/migrations |
| 20270106000001_gate_app_grant_hardening.sql | -- 20270106000001_gate_app_grant_hardening.sql | database/migrations |
| 20270106000002_operator_actions_readonly_app.sql | -- 20270106000002_operator_actions_readonly_app.sql | database/migrations |
| 20270106000003_force_rls_high_value_tables.sql | -- 20270106000003_force_rls_high_value_tables.sql | database/migrations |
| 20270106000004_slos.sql | -- Batch I3: SLO tracking — 3 SLOs with a per-snapshot burn-rate metric. | database/migrations |
| 20270106000005_api_metrics_forensics.sql | -- Batch I4: request-id + forensic columns on api_metrics. | database/migrations |
| 20270106000006_automation_controls_wire_llm_sms_audit.sql | -- Batch I5: wire the LLM / SMS / email / audit-rotation / backup | database/migrations |
| 20270106000007_kill_switch_rearm.sql | -- Batch J2: dual-control re-arm for automation kill switches. | database/migrations |
| 20270107000000_mfa_webauthn.sql | BEGIN; | database/migrations |
| 20270108000000_compensating_controls_m1_m2_m5_m6.sql | -- 20270108000000_compensating_controls_m1_m2_m5_m6.sql | database/migrations |
| 20270108000001_m2_privileged_login_template.sql | -- 20270108000001_m2_privileged_login_template.sql | database/migrations |
| 20270108000002_m5_self_approval_guard.sql | -- 20270108000002_m5_self_approval_guard.sql | database/migrations |
| 20270109000000_session_family_and_refresh_reuse.sql | -- Part 6 — Session / Refresh Token Lifecycle | database/migrations |
| 20270109000001_fix_legacy_mfa_trigger_column.sql | BEGIN; | database/migrations |
| 20270110000001_fix_mfa_trigger_webauthn_table.sql | BEGIN; | database/migrations |
| 20270111000001_telegram_deep_links.sql | -- 20270111000001_telegram_deep_links.sql | database/migrations |
| 20270111000002_telegram_bot_integration.sql | -- 20270111000002_telegram_bot_integration.sql | database/migrations |
| 20270112000000_sentinel_surfaced_fixes.sql | -- 20270112000000_sentinel_surfaced_fixes.sql | database/migrations |
| 20270112000001_class_assignment_indexes_triggers.sql | -- 20270112000001: Index + trigger normalization for class assignment queries. | database/migrations |
| 20270113000001_student_academic_status.sql | -- 20270113000001: Student academic status mapping | database/migrations |
| 20270114000001_new_roles_and_two_person_status.sql | -- 20270114000001_new_roles_and_two_person_status.sql | database/migrations |
| 20270115000001_entity_foundation.sql | -- 20270115000001_entity_foundation.sql | database/migrations |
| 20270116000001_marks_exams_fees_library.sql | -- 20270116000001_marks_exams_fees_library.sql | database/migrations |
| 20270116000002_attendance_disputes.sql | -- ============================================================================ | database/migrations |
| 20270116000003_movement_scan_category.sql | -- ============================================================================ | database/migrations |
| 20270117000001_birthday_notifications.sql | -- 20270117000001_birthday_notifications.sql | database/migrations |
| 20270118000001_personalization_surface.sql | -- Migration: 20270118000001_personalization_surface.sql | database/migrations |
| 20270119000001_sakuga_theme.sql | -- 20270119: Sakuga anime-VFX theme for female students | database/migrations |
| 20270120000001_audit_security_fixes.sql | -- 20270120: Two security fixes found during the full role endpoint audit. | database/migrations |
| 20270121000001_conduct_flags.sql | -- 20270121000001_conduct_flags.sql | database/migrations |
| 20270122000001_preference_layers.sql | -- 20270122000001_preference_layers.sql | database/migrations |
| 20270123000001_trait_stack.sql | -- 20270123000001_trait_stack.sql | database/migrations |
| 20270124000001_universal_disputes.sql | -- 20270124000001_universal_disputes.sql | database/migrations |
| 20270125000001_event_feedback.sql | -- Migration: event_feedback table — the VERIFY step of the event loop. | database/migrations |
| 20270126000001_grant_audit_delete.sql | -- 20270126000001_grant_audit_delete.sql | database/migrations |
| 20270127000001_grant_operator_actions_forecast.sql | -- infra_forecaster (worker) runs as gate_app and INSERTs operator_actions | database/migrations |
| 20270128000001_academic_subsystem.sql | -- 20270128000001_academic_subsystem.sql | database/migrations |
| 20270129000001_class_comms_saas.sql | -- 20270129000001_class_comms_saas.sql | database/migrations |
| 20270129000002_widen_audit_actions_class_comm.sql | -- 20270129000002_widen_audit_actions_class_comm.sql | database/migrations |
| 20270129000003_class_comm_plan.sql | -- 20270129000003_class_comm_plan.sql | database/migrations |
| 20270129000004_class_comm_reps.sql | -- 20270129000004_class_comm_reps.sql | database/migrations |
| 20270129000005_academic_workflow_engine.sql | -- 20270129000005_academic_workflow_engine.sql | database/migrations |
| 20270129000006_add_html_column_email_queue.sql | -- 20270129000006_add_html_column_email_queue.sql | database/migrations |
| 20270129000007_add_complaint_respondent_details.sql | -- 20270129000007_add_complaint_respondent_details.sql | database/migrations |
| 20270129000008_class_session_reviews.sql | -- 20270129000008_class_session_reviews.sql | database/migrations |
| 20270129000009_class_confirmation_and_assignments.sql | -- 20270129000009_class_confirmation_and_assignments.sql | database/migrations |
| 20270129000010_vp_flags.sql | -- database/migrations/20270129000010_vp_flags.sql | database/migrations |
| 20270129000011_mess_eligibility.sql | -- 20270129000010_mess_eligibility.sql | database/migrations |
| 20270130000001_institutional_cases.down.sql | -- 20270130000001_institutional_cases.sql (down) | database/migrations |
| 20270130000001_institutional_cases.sql | -- 20270130000001_institutional_cases.sql | database/migrations |
| 20270130000002_institutional_workflows_authority.down.sql | -- 20270130000002_institutional_workflows_authority.sql (down) | database/migrations |
| 20270130000002_institutional_workflows_authority.sql | -- 20270130000002_institutional_workflows_authority.sql | database/migrations |
| 20270130000003_institutional_decisions.down.sql | -- 20270130000003_institutional_decisions.sql (down) | database/migrations |
| 20270130000003_institutional_decisions.sql | -- 20270130000003_institutional_decisions.sql | database/migrations |
| 20270130000004_institutional_impact_attention_emergency.down.sql | -- 20270130000004_institutional_impact_attention_emergency.sql (down) | database/migrations |
| 20270130000004_institutional_impact_attention_emergency.sql | -- 20270130000004_institutional_impact_attention_emergency.sql | database/migrations |
| 20270130000005_institutional_audit_hardening.down.sql | -- 20270130000005_institutional_audit_hardening.sql (down) | database/migrations |
| 20270130000005_institutional_audit_hardening.sql | -- 20270130000005_institutional_audit_hardening.sql | database/migrations |
| 20270130000006_institutional_reference_domains.down.sql | DELETE FROM public.workflow_definitions WHERE code IN ('academic_status','security_incident'); | database/migrations |
| 20270130000006_institutional_reference_domains.sql | -- ============================================================ | database/migrations |
| 20270131000001_fix_exam_branch_seed_role.down.sql | -- Down for 20270131000001_fix_exam_branch_seed_role.sql | database/migrations |
| 20270131000001_fix_exam_branch_seed_role.sql | -- 20270131000001_fix_exam_branch_seed_role.sql | database/migrations |
| 20270131000002_attendance_disputes_gate_app_rls.down.sql | -- Rollback 20270131000002_attendance_disputes_gate_app_rls.sql | database/migrations |
| 20270131000002_attendance_disputes_gate_app_rls.sql | -- 20270131000002_attendance_disputes_gate_app_rls.sql | database/migrations |
| 20270131000003_gate_records_control_plane.sql | -- 20270131000003_gate_records_control_plane.sql | database/migrations |
| 20270131000004_gate_records_seeds.sql | -- 20270131000004_gate_records_seeds.sql | database/migrations |
| 20270131000005_ops_rules.sql | -- 20270131000005_ops_rules.sql | database/migrations |
| 20270131000006_extend_notifications_mess_tokens_class_periods.sql | -- 20270131000006_extend_notifications_mess_tokens_class_periods.sql | database/migrations |
| 20270131000007_mess_menu_and_interest_polls.sql | -- 20270131000007_mess_menu_and_interest_polls.sql | database/migrations |
| 20270131000008_seed_ops_rules.sql | -- 20270131000008_seed_ops_rules.sql | database/migrations |
| 20270131000009_mess_tokens_v2.sql | -- 20270131000009_mess_tokens_v2.sql | database/migrations |
| 20270131000010_mess_special_schedules.sql | -- 20270131000010_mess_special_schedules.sql | database/migrations |
| 20270131000011_mess_interest_v2.sql | -- 20270131000011_mess_interest_v2.sql | database/migrations |
| 20270131000012_seed_mess_reference.sql | -- 20270131000012_seed_mess_reference.sql | database/migrations |
| 20270131000013_campus_locations.sql | -- 20270131000013_campus_locations.sql | database/migrations |
| 20270131000014_security_posts.sql | -- 20270131000014_security_posts.sql | database/migrations |
| 20270131000015_security_shifts.sql | -- 20270131000015_security_shifts.sql | database/migrations |
| 20270131000016_sos.sql | -- 20270131000016_sos.sql | database/migrations |
| 20270131000017_seed_security.sql | -- 20270131000017_seed_security.sql | database/migrations |
| 20270131000018_student_presence.sql | -- 20270131000018_student_presence.sql | database/migrations |
| 20270131000019_student_identity_qr.sql | -- 20270131000019_student_identity_qr.sql | database/migrations |
| 20270131000020_class_requests_v2.sql | -- 20270131000020_class_requests_v2.sql | database/migrations |
| 20270131000021_campus_feed.sql | -- 20270131000021_campus_feed.sql | database/migrations |
| 20270131000022_activity_feed.sql | -- 20270131000022_activity_feed.sql | database/migrations |
| 20270131000023_achievements.sql | -- 20270131000023_achievements.sql | database/migrations |
| 20270131000024_seed_student_scope.sql | -- 20270131000024_seed_student_scope.sql | database/migrations |
| 20270131000025_security_handover_and_extra_shifts.sql | -- 20270131000025_security_handover_and_extra_shifts.sql | database/migrations |
| 20270131000026_worker_types_and_logs.sql | -- 20270131000026_worker_types_and_logs.sql | database/migrations |
| 20270131000027_campus_locations_occupant_type.sql | -- 20270131000027_campus_locations_occupant_type.sql | database/migrations |
| 20270131000028_circular_pipeline.sql | -- 20270131000028_circular_pipeline.sql | database/migrations |
| 20270131000029_circular_relay_and_revisions.sql | -- 20270131000029_circular_relay_and_revisions.sql | database/migrations |
| 20270131000030_seed_circular_routing_rules.sql | -- 20270131000030_seed_circular_routing_rules.sql | database/migrations |
| 20270131000031_admin_supervisor_ops.sql | -- 20270131000031_admin_supervisor_ops.sql | database/migrations |
| 20270131000032_faculty_and_hostel_ops.sql | -- 20270131000032_faculty_and_hostel_ops.sql | database/migrations |
| 20270131000033_versioned_academic_core.sql | -- 20270131000033_versioned_academic_core.sql | database/migrations |
| 20270131000034_institutional_deadlines.sql | -- 20270131000034_institutional_deadlines.sql | database/migrations |
| 20270131000035_pass_and_visitor_snapshots.sql | -- 20270131000035_pass_and_visitor_snapshots.sql | database/migrations |
| 20270131000036_v4_semesters_courses_and_ay_lifecycle.sql | -- 20270131000036_v4_semesters_courses_and_ay_lifecycle.sql | database/migrations |
| 20270131000037_backup_and_maintenance_center.sql | -- 20270131000037_backup_and_maintenance_center.sql | database/migrations |
| 20270131000038_storage_devices_and_repos.sql | -- 20270131000038_storage_devices_and_repos.sql | database/migrations |
| 20270131000039_usb_backup_hardening.sql | -- 20270131000039_usb_backup_hardening.sql | database/migrations |
| 20270131000040_group_chat.sql | -- 20270131000040_group_chat.sql | database/migrations |
| 20270131000041_class_authority_bridge.sql | -- 20270131000041_class_authority_bridge.sql | database/migrations |
| 20270131000042_confirmed_knowledge_and_announcements.sql | -- 20270131000042_confirmed_knowledge_and_announcements.sql | database/migrations |
| 20270131000043_agent_traces.sql | -- 20270131000043_agent_traces.sql | database/migrations |
| 20270131000044_chat_moderation_and_mute.sql | -- 20270131000044_chat_moderation_and_mute.sql | database/migrations |
| 20270131000045_chat_recall_and_tombstone.sql | -- 20270131000045_chat_recall_and_tombstone.sql | database/migrations |
| 20270131000046_chat_and_agent_write_rls.sql | BEGIN; | database/migrations |
| 20270131000047_student_parent_visits.sql | -- 20270131000047_student_parent_visits.sql | database/migrations |
| 20270131000048_student_academic_plans.sql | -- 20270131000048_student_academic_plans.sql | database/migrations |
| 20270131000049_campus_facility_feedback.sql | -- 20270131000049_campus_facility_feedback.sql | database/migrations |
| 20270131000050_attendance_condonations_and_policy.sql | -- Migration 50: attendance condonations + credit-promotion + non-credit status. | database/migrations |
| 20270131000051_zero_hardcoding_campus_os.sql | -- Migration 51: Zero-Hardcoding Campus OS foundation (Phase 1). | database/migrations |
| 20270131000052_governance_and_facility_seeds.sql | -- Migration 52: Governance & Future Scope + Facility/Workflow Seeds | database/migrations |
| 20270131000053_autonomous_kb_ingest_outbox.sql | -- Migration 53: Autonomous Campus OS — crash-safe circular ingest outbox | database/migrations |
| 20270131000054_operational_policy_seeds.sql | -- Migration 54: Autonomous Campus OS — operational policy seeds + cold-archive | database/migrations |
| 20270131000055_versioned_policy_tables.sql | -- Migration 55: Versioned Policy-as-Data (Draft -> Dry-Run -> Approve -> Publish) | database/migrations |
| 20270131000056_autonomy_reliability.sql | -- Migration 56: Deterministic Reliability Layer | database/migrations |
| 20270131000057_course_registration_engine.sql | -- database/migrations/20270131000057_course_registration_engine.sql | database/migrations |
| 20270131000058_document_scanner_engine.sql | -- database/migrations/20270131000058_document_scanner_engine.sql | database/migrations |
| 20270131000059_master_reliability_tables.sql | -- database/migrations/20270131000059_master_reliability_tables.sql | database/migrations |
| 20270131000060_presence_gateway.sql | CREATE EXTENSION IF NOT EXISTS "pgcrypto"; | database/migrations |
| 20270201000000_webhooks_maintenance.sql | -- Adds full-control tables for the sysadmin webhooks + maintenance views. | database/migrations |
| 20270201000058_autopilot_outbox_bridge.sql | -- U003: AUTOPILOT outbox bridge (cross-DB event fan-out). | database/migrations |
| 20270202000000_branch_import_keys_and_session_locations.sql | -- 20270202000000_branch_import_keys_and_session_locations.sql | database/migrations |
| 20270202000059_student_os_contract.sql | -- Migration 59: student-OS contract backing. | database/migrations |
| 20270203000000_universityos_core.sql | -- UniversityOS Core Multi-Tenant & Autonomous Engine Schema | database/migrations |
| 20270203000060_fees_aid_contract.sql | -- Migration 60: fees & aid contract backing (zero-hardcoding). | database/migrations |
| 20270204000061_persistence_gap_fill.sql | -- ============================================================================ | database/migrations |
| 20270204000062_ops_family_tables.sql | -- ============================================================================ | database/migrations |
| 20270205000001_faculty_gatekeeper.sql | -- Faculty Stage-1 Gatekeeper: register locks, amendments, CIE, KB, bridge, | database/migrations |
| 20270205000063_hod_os_contract.sql | -- ============================================================================ | database/migrations |
| 20270205000064_admin_steward_contract.sql | -- ============================================================================ | database/migrations |
| 20270205000065_public_portal_config.sql | CREATE TABLE IF NOT EXISTS public.public_portal_config ( | database/migrations |
| 20270206000001_class_schedule_attendance.sql | -- 20270206000001_class_schedule_and_attendance.sql | database/migrations |
| 20270206000002_universal_governance_actions.sql | -- ============================================================================ | database/migrations |
| 20270210000001_hostel_structure_config.sql | -- ============================================================================ | database/migrations |
| 20270210000002_duty_schedule.sql | -- 20270210000002_duty_schedule.sql | database/migrations |
| 20271130000001_missing_kernel_tables.sql |  | database/migrations |
| 20271201000000_student_role_repair.sql | -- ============================================================================ | database/migrations |
| 20271201000001_student_role_repair_fees.sql | -- ============================================================================ | database/migrations |
| 20271201000002_student_role_repair_registration.sql | -- ============================================================================ | database/migrations |
| 20271207000001_add_statutory_committee_roles.sql | -- 20271207000001_add_statutory_committee_roles.sql | database/migrations |
| 20271207000002_course_registration_sections.sql | -- database/migrations/20271207000002_course_registration_sections.sql | database/migrations |
| 20271207000003_course_registration_policy_seed.sql | -- database/migrations/20271207000003_course_registration_policy_seed.sql | database/migrations |
| 20271207000004_course_registration_membership_audit.sql | -- database/migrations/20271207000004_course_registration_membership_audit.sql | database/migrations |
| 20271209000001_allocation_windows_and_roster_bindings.sql | -- 20271209000001_allocation_windows_and_roster_bindings.sql | database/migrations |
| 20271209000002_branch_regulation_catalog_layer.sql | -- 20271209000002_branch_regulation_catalog_layer.sql | database/migrations |
| 20271215000001_study_materials_subject_description.sql | -- Additive columns so the study-materials feed can carry the subject and a | database/migrations |
| 20271218000001_class_schedule_flexibility.sql | -- 20271218000001_class_schedule_flexibility.sql | database/migrations |
| 20271220000001_security_guard_live_location.sql | -- Guard live location + security presence dispatch | database/migrations |
| 20271220000002_guard_post_assignments.sql | -- Guard post / location schedule: locations guarded by security staff | database/migrations |
| 20271220000003_positions_hierarchy.sql | -- Migration: positions, person_positions, and hierarchy_relationships | database/migrations |
| 20271221000001_classes_configuration.sql | -- ============================================================================ | database/migrations |
| 20271222000001_registration_retention_copies.sql | -- database/migrations/20271222000001_registration_retention_copies.sql | database/migrations |
| 20271222000002_committee_admin_only_quorum.sql | -- database/migrations/20271222000002_committee_admin_only_quorum.sql | database/migrations |
| 20271223000001_chat_stickers.sql | -- 20271223000001_chat_stickers.sql | database/migrations |
| 20271224000001_chat_reactions_and_gap_card.sql | -- 20271224000001_chat_reactions_and_gap_card.sql | database/migrations |
| 20271225000001_attendance_records_class_id.sql | -- 20271225000001_attendance_records_class_id.sql | database/migrations |
| 20271225000002_declarative_kernel.sql | -- Migration 57: Declarative Execution Kernel | database/migrations |
| 20271225000003_shifts.sql | -- 20271225000003_shifts.sql | database/migrations |
| 20271225000004_workspace_presets.sql | -- Workspace presets for the SysAdmin Mission Control bento canvas (spec §1.1) | database/migrations |
| 20271225000005_supervisor_department_feedback.sql | CREATE TABLE IF NOT EXISTS public.supervisor_department_feedback ( | database/migrations |
| 20271225000006_face_time_and_reconciliation.sql | -- 20271225000006_face_time_and_reconciliation.sql | database/migrations |
| 20271225000007_presence_and_dynamic_taxonomy.sql | -- 20271225000007_presence_and_dynamic_taxonomy.sql | database/migrations |
| 20271225000008_monitoring_core.sql | -- 20271225000008_monitoring_core.sql | database/migrations |
| 20271225000009_roll_format_rules_and_import_staging.sql | -- ============================================================================ | database/migrations |
| 20271225000010_class_student_count_guard.sql | -- ============================================================================ | database/migrations |
| 20271225000011_branch_regulation_bindings.sql | -- ============================================================================ | database/migrations |
| _legacy_20261012000001_drop_sso_mfa_pin_tables.sql | -- NOTE: DELIBERATE NO-OP. The SSO/MFA/PIN table drops actually happened in | database/migrations |
| _legacy_20261012072619_mess_add_vendor_column.sql | -- NOTE: No-op scaffolding migration (self-record insert only; no DDL). | database/migrations |

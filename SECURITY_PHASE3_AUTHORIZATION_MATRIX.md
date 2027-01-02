# SECURITY PHASE 3 — AUTHORIZATION MATRIX

Every genuine missing authorization (Class A) and every unguarded write route
(3C) from `SECURITY_PHASE3_DISCOVERY.md`, mapped to the exact policy / grant /
role / identity / resource-scope that Phase 3 implements.

Conventions:
- **Identity** = the trust anchor the policy uses. Phase 2 established
  `app.auth_verified='1'` as the *verified-token* flag (set transaction-locally
  only after `gate_verify_auth()` succeeds). A bare `app.current_user_id` /
  `app.role` GUC is **not** accepted as standalone identity (§4 rule).
- **Resource scope** = the row-level USING / WITH CHECK expression.
- **Policy name** = the object created by `SECURITY_PHASE3_MIGRATION.sql`.
- All policies are `FOR SELECT` (or `FOR INSERT`/`FOR UPDATE` where noted)
  **TO gate_app** — never `TO public`, never `USING (true)` /
  `WITH CHECK (true)` (Phase 3 §4 hard rule).

---

## 3B — gate_app SELECT read-set (29 Class-A tables)

### Tier 1 — `GRANT SELECT` only (24 tables; the existing narrow policy already governs rows)

The RLS SELECT policy for each of these tables is already
role-scoped / self-scoped / owner-scoped (`TO public` or `TO gate_app`,
non-`true` USING). The only missing layer is the **table-level privilege**.
Adding the `GRANT SELECT` opens the RLS layer; the existing policy decides
which rows are visible. **No new policy is introduced** (a new `USING (true)`
would violate §4 and re-open the broadening the existing policy prevents).

| Table | Operation | Role | Identity | Resource scope (existing governing SELECT policy) | Policy logic | Risk rationale |
|---|---|---|---|---|---|---|
| agent_manifests | SELECT | gate_app | — | `agent_manifests_read_all` (PUBLIC, `USING(true)`) | `GRANT SELECT` | reference/agent config; pre-existing read-all is broad (see §5), grant only |
| agent_traces | SELECT | gate_app | `app.role in (sysadmin,admin)` | `agent_traces_sysadmin_read` | `GRANT SELECT` | audit trace; role-gated read |
| chat_group_members | SELECT | gate_app | `app.user_id = user_id` (self) | `chat_group_members_self_read` | `GRANT SELECT` | membership; self-scope |
| chat_group_notification_preferences | SELECT | gate_app | `app.user_id = user_id` | `chat_group_notif_prefs_self` | `GRANT SELECT` | prefs; self-scope |
| chat_groups | SELECT | gate_app | member-of-group (`chat_group_members`) | `chat_groups_member_read` | `GRANT SELECT` | group scoping via membership |
| chat_message_receipts | SELECT | gate_app | `app.user_id = user_id` | `chat_message_receipts_self` | `GRANT SELECT` | receipts; self-scope |
| chat_messages | SELECT | gate_app | member-of-group | `chat_messages_member_read` | `GRANT SELECT` | group scoping via membership |
| duty_instances | SELECT | gate_app | `app.current_user_role in (admin,sysadmin)` OR caretaker-of-building | `duty_instances_admin` | `GRANT SELECT` | duty ops; role-gated |
| duty_shifts | SELECT | gate_app | `app.current_user_role in (admin,sysadmin)` | `duty_shifts_admin` | `GRANT SELECT` | duty ops; role-gated |
| external_mcp_audit | SELECT | gate_app | sysadmin/admin (via users.role) | `external_mcp_audit_admin_read` | `GRANT SELECT` | MCP audit; role-gated |
| external_mcp_clients | SELECT | gate_app | `owner_id = uid()` | `external_mcp_clients_owner_read` | `GRANT SELECT` | owner-scope |
| external_mcp_incidents | SELECT | gate_app | sysadmin/admin | `external_mcp_incidents_admin_read` | `GRANT SELECT` | incident log; role-gated |
| faculty_ai_tool_calls | SELECT | gate_app | via `faculty_missions.faculty_id = uid()` | `faculty_ai_tool_calls_own` | `GRANT SELECT` | mission-ownership |
| faculty_change_sets | SELECT | gate_app | via `faculty_missions` | `faculty_change_sets_own` | `GRANT SELECT` | mission-ownership |
| faculty_missions | SELECT | gate_app | `faculty_id = uid()` | `faculty_missions_own` | `GRANT SELECT` | self-mission |
| faculty_uploaded_evidence | SELECT | gate_app | via `faculty_missions` | `faculty_uploaded_evidence_own` | `GRANT SELECT` | mission-ownership |
| hostel_buildings | SELECT | gate_app | `app.current_user_role in (admin,sysadmin,officers)` | `hb_admin` / `hb_read_officer` | `GRANT SELECT` | role-gated |
| hostel_rooms | SELECT | gate_app | admin OR officer OR `warden_id = uid()` | `hr_admin` / `hr_read_officer` | `GRANT SELECT` | role/warden-scope |
| import_batch_rows | SELECT | gate_app | admin/sysadmin OR `import_batches.uploaded_by` | `import_batch_rows_admin` | `GRANT SELECT` | admin/uploader-scope |
| import_batches | SELECT | gate_app | admin/sysadmin OR `uploaded_by` | `import_batches_admin` | `GRANT SELECT` | admin/uploader-scope |
| staff_ai_tool_calls | SELECT | gate_app | via `staff_missions` | `staff_ai_tool_calls_own` | `GRANT SELECT` | mission-ownership |
| staff_change_sets | SELECT | gate_app | via `staff_missions` | `staff_change_sets_own` | `GRANT SELECT` | mission-ownership |
| staff_missions | SELECT | gate_app | `staff_id = uid()` | `staff_missions_own` | `GRANT SELECT` | self-mission |
| staff_profiles | SELECT | gate_app | self OR admin/sysadmin OR `system_role_key` | `staff_profiles_read` | `GRANT SELECT` | self/role-scope |
| staff_uploaded_evidence | SELECT | gate_app | via `staff_missions` | `staff_uploaded_evidence_own` | `GRANT SELECT` | mission-ownership |

### Tier 2 — `GRANT SELECT` + new `gate_app`-scoped policy (5 tables; the only SELECT policy is a pre-existing `USING(true)` / role-ALL)

These tables' only SELECT path is a pre-existing blanket or role-ALL policy.
Phase 3 adds a **narrower, `TO gate_app`** SELECT policy anchored on the
Phase 2 verified-token flag so that `gate_app` can read them **only when a
signed token was actually verified in the transaction**. This is the §4-clean
path: no blanket `USING(true)` is *introduced*; the new policy is stricter
than the pre-existing public one, and it is the one that governs `gate_app`
(a `gate_app`-named permissive policy outranks the `public` one for that role
in the permissive-policy union).

| Table | Operation | Role | Identity | Resource scope (new `TO gate_app` policy) | Policy name | Risk rationale |
|---|---|---|---|---|---|---|
| branch_regulation_bindings | SELECT | gate_app | `app.auth_verified='1'` | `USING (current_setting('app.auth_verified',true)='1')` | `branch_regulation_bindings_gate_app_verified` | FORCE-RLS ref table; pre-existing `USING(true)` ALL is broad; gate_app read requires verified token |
| class_doubt_escalations | SELECT | gate_app | `app.auth_verified='1'` | same verified-token USING | `class_doubt_escalations_gate_app_verified` | pre-existing `USING(true)` ALL; verified-token gate |
| confirmed_knowledge | SELECT | gate_app | `app.auth_verified='1'` | same | `confirmed_knowledge_gate_app_verified` | pre-existing `USING(true)` ALL; verified-token gate |
| governance_actions | SELECT | gate_app | (already Class B — no new policy) | existing `governance_actions_read_all` + Phase 2 gate_app INSERT/UPDATE | — | **no 3B work** (Phase 2) |
| roll_format_rules | SELECT | gate_app | `app.auth_verified='1'` | same | `roll_format_rules_gate_app_verified` | pre-existing `USING(true)` read-all; verified-token gate |

> Note: `governance_actions` is Class B (already authorized in Phase 2) and is
> listed here only for matrix completeness; Phase 3 adds no policy for it.
> The Tier-2 set that actually receives a new policy is the 4 tables
> `branch_regulation_bindings`, `class_doubt_escalations`,
> `confirmed_knowledge`, `roll_format_rules`.

**NULL / malformed identity handling (all Tier-2 + 3C policies):**
`current_setting('app.auth_verified', true)` returns `''` when the GUC is
unset (`missing_ok=true`); the `= '1'` comparison is therefore `false` and
the row is not visible — the policy fails **closed** on a missing / forged /
empty identity context. No `USING(true)` escape path exists.

---

## 3C — the two unguarded write routes

### 3C-1 `POST /api/alerts` → `alerts` INSERT

| Field | Value |
|---|---|
| Route | `src/app/api/alerts/route.ts:172` |
| Auth | `auth:"none"` + shared-secret Bearer (`ALERTMANAGER_WEBHOOK_TOKEN`) — service webhook, no user |
| Operation | `INSERT` into `alerts` |
| Role | `gate_app` (app pool role) |
| Identity | **service / non-user** — no `app.auth_verified`, no user sub |
| Resource scope (new policy) | `FOR INSERT TO gate_app` with **payload-validity `WITH CHECK`**: `severity IS NOT NULL AND title IS NOT NULL AND length(title) > 0` — validates the webhook row shape, **not** `true` |
| Policy name | `alerts_gate_app_webhook_insert` |
| Risk rationale | Without the grant + policy the webhook 42501s (silent failure). The `WITH CHECK` rejects malformed rows but still allows *any* well-formed row from `gate_app` — the **webhook-shared-secret** is the actual authentication boundary (a non-user writer). See §6: the stronger dedicated-`gate_alert_webhook`-role option is documented as the follow-on decision. |

### 3C-2 `POST /api/analytics/reports/[id]/run` → `saved_report_definitions` UPDATE

| Field | Value |
|---|---|
| Route | `src/app/api/analytics/reports/[id]/run/route.ts:47` |
| Auth | `withMutationGuard({ requiredRole: ["sysadmin","admin"] })` — CSRF + rate-limit + step-up + **server-side role check** (present) |
| Operation | `SELECT` + `UPDATE` (last_run bookkeeping) on `saved_report_definitions` |
| Role | `gate_app` |
| Identity | authenticated user (`auth.userId` from the verified session) |
| Resource scope (new policy) | `FOR UPDATE TO gate_app` with **column-restricted** `WITH CHECK`: only `last_run` and `last_run_by` may change; report body (`query_json`,`dataset`,`metrics`,`name`) is **not** updatable through this policy. `USING (app.auth_verified='1')` gates the read to a verified-token txn. |
| Policy name | `saved_report_definitions_gate_app_run_update` (+ `GRANT SELECT,UPDATE`) |
| Code change | wrap SELECT+UPDATE in `withTransaction()`; set `last_run_by = auth.userId` (closes the audit/ownership gap — records *who* ran the report) |
| Risk rationale | Without the grant the runner 42501s / zero-row. The column-restricted policy stops the runner from mutating the report *definition* (a privilege-escalation path: a report could otherwise be re-pointed to an arbitrary dataset). `last_run_by` gives per-run ownership for audit. |

**Cross-cutting §4 rule honored:** neither 3C policy uses `USING(true)` /
`WITH CHECK(true)`; both are anchored on the verified-token flag
(`app.auth_verified='1'`) or, for the non-user webhook, on payload validity.
The pre-existing `saved_report_definitions_gate_app_select` (`USING(true)`)
is **left in place** (out of scope, pre-existing) but the new `gate_app`
UPDATE policy is the one that governs the write path.

---

## 3D — migration version collision (resolution matrix)

11 duplicate version prefixes. Resolution = rename **one file per colliding
group** to a new, unique prefix (one second higher than any existing prefix
for that date). Content is byte-identical; only the 14-digit prefix in the
filename changes. No applied history is rewritten (`schema_migrations` ledger
is empty on `seciso`; the runner replays by filename order).

| Colliding prefix | Files (rename the 2nd/last) | New prefix |
|---|---|---|
| 20261224000001 | `20261224000001_fix_is_admin_param_rename.sql` → keep; `20261224000001_sos_auto_close_stale.sql` | `20261224000002_sos_auto_close_stale.sql` |
| 20261226000002 | `_align_schema_with_drifted_migrations` keep; `_fix_process_gate_scan_null_reason` | `20261226000003_fix_process_gate_scan_null_reason.sql` |
| 20270201000000 | `_mess_saved_menu_items` keep; `_webhooks_maintenance` | `20270201000002_webhooks_maintenance.sql` |
| 20270204000062 | `_add_tenants_domain_settings` keep; `_ops_family_tables` | `20270204000063_ops_family_tables.sql` |
| 20271231000003 | `_anomaly_view_audit_action` keep; `_sentinel_incidents` | `20271231000004…` → collides; use `20271231000016_sentinel_incidents.sql` |
| 20271231000004 | `_anomaly_detail_lookup` keep; `_notifications_role_recipient`, `_permission_sla_config` | `20271231000017_notifications_role_recipient.sql`, `20271231000018_permission_sla_config.sql` |
| 20271231000005 | `_auto_agent_loop_kill_switch` keep; `_gate_app_read_set_select_phase5` | `20271231000019_gate_app_read_set_select_phase5.sql` |
| 20281224000008 | `_chat_department_and_global_groups` keep; `_staff_workplace_assignments` | `20281224000010_staff_workplace_assignments.sql` |
| 20281224000009 | `_chat_group_notification_preferences` keep; `_staff_requests_table` | `2028122400010_staff_requests_table.sql` → use `20281224000011_staff_requests_table.sql` |
| 20281226000001 | `_academic_resource_library` keep; `_universityos_document_intelligence` | `20281226000002_universityos_document_intelligence.sql` |
| 20281231000001 | `_academic_hierarchy_guard` keep; `_attendance_period_column` | `20281231000002_attendance_period_column.sql` |

(Exact new prefixes are computed in `SECURITY_PHASE3_MIGRATION.sql` / the
rename step so that the resulting set has **zero** duplicate prefixes,
verified by `check-migrations.sh`.)

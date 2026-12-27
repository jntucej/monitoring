# CEJOS Agent Tool Catalog (endpoint → tool-calling design)

**Generated:** 2026-12-27 · **Source:** static analysis of `src/app/api/**/route.ts` (`scripts/generate-agent-tool-catalog.mjs`)
**Evidence:** Discovered (source) — no server/DB. Regenerate: `node scripts/generate-agent-tool-catalog.mjs --json /tmp/agent-tools.json --md docs/agent-tool-catalog.md`

## Summary

| Metric | Value |
|---|---|
| API route files scanned | 1422 |
| Candidate agent tools | 1694 |
| Excluded plumbing (auth/webhooks/sse/etc.) | 117 |
| Domains | 149 |
| By risk | write: 843, read: 777, sensitive_read: 74 |
| By capability | agent.propose: 675, agent.read: 851, agent.write: 168 |

## How this maps to the existing tool-calling stack

- **Executor:** `src/lib/agent/toolGateway.ts` (`executeAgentTool`) — the single agent backend.
- **Role gate:** `model-runtime/permission-engine.ts` (`canInvokeAgentTool`) — maps `AgentToolIdentity` → `requiredCapabilities` (`agent.read` / `agent.propose` / `agent.write`).
- **Read tools:** `src/lib/agent/tools/<role>/read-tools.ts` (48 role dirs) — pure reads returning `ReadOutcome<T>`.
- **External registry:** `src/lib/mcp/external-read-only-registry.ts` — deny-by-default, read-only only.
- **This catalog** is the *design input*: each row is a candidate tool. A tool becomes invokable only when (a) it appears in `AgentToolIdentity`, (b) `permission-engine` grants the capability to the caller's role, and (c) a handler exists in `toolGateway` or a role read-tools module. The catalog does NOT auto-register anything.

## Tool name convention

`<domain>.<verb>_<resource>` — e.g. `admin.attendance.get_roster`, `faculty.get_my_classes`. `parameterized: true` means the route has a dynamic segment (`[id]`) that must become a tool argument.

## Risk & capability classes

| Class | Meaning | Capability |
|---|---|---|
| `read` | GET, non-sensitive | `agent.read` |
| `sensitive_read` | GET over security/audit/credentials | `agent.read` + step-up |
| `write` | POST/PUT/PATCH/DELETE | `agent.propose` (POST) or `agent.write` (PUT/PATCH/DELETE) |

---

## Catalog by domain

### `academic` — 37 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `academic.create_branches` | POST | `/api/academic/branches` | admin, sysadmin | write | agent.propose |
| `academic.create_branches_code_dry_run` | POST | `/api/academic/branches/[code]/dry-run` | admin, sysadmin | write | agent.propose |
| `academic.create_catalogs` | POST | `/api/academic/catalogs` | admin, sysadmin, principal, oie | write | agent.propose |
| `academic.create_courses` | POST | `/api/academic/courses` | admin, sysadmin | write | agent.propose |
| `academic.create_courses_code_dry_run` | POST | `/api/academic/courses/[code]/dry-run` | admin, sysadmin | write | agent.propose |
| `academic.create_deadlines` | POST | `/api/academic/deadlines` | hod, dean, oie, vice_principal, principal, admin, sysadmin | write | agent.propose |
| `academic.create_entry_modes` | POST | `/api/academic/entry-modes` | admin, sysadmin | write | agent.propose |
| `academic.create_entry_modes_code_dry_run` | POST | `/api/academic/entry-modes/[code]/dry-run` | admin, sysadmin | write | agent.propose |
| `academic.create_programs` | POST | `/api/academic/programs` | admin, sysadmin | write | agent.propose |
| `academic.create_programs_code_dry_run` | POST | `/api/academic/programs/[code]/dry-run` | admin, sysadmin | write | agent.propose |
| `academic.create_promote` | POST | `/api/academic/promote` | oie, principal, admin, sysadmin | write | agent.propose |
| `academic.create_regulations` | POST | `/api/academic/regulations` | admin, sysadmin | write | agent.propose |
| `academic.create_regulations_code_dry_run` | POST | `/api/academic/regulations/[code]/dry-run` | admin, sysadmin | write | agent.propose |
| `academic.create_students_id_history` | POST | `/api/academic/students/[id]/history` | hod, dean, oie, vice_principal, principal, admin, sysadmin | write | agent.propose |
| `academic.create_years` | POST | `/api/academic/years` | admin, sysadmin | write | agent.propose |
| `academic.create_years_code_dry_run` | POST | `/api/academic/years/[code]/dry-run` | admin, sysadmin | write | agent.propose |
| `academic.delete_branches_code` | DELETE | `/api/academic/branches/[code]` | admin, sysadmin | write | agent.write |
| `academic.delete_courses_code` | DELETE | `/api/academic/courses/[code]` | admin, sysadmin | write | agent.write |
| `academic.delete_entry_modes_code` | DELETE | `/api/academic/entry-modes/[code]` | admin, sysadmin | write | agent.write |
| `academic.delete_programs_code` | DELETE | `/api/academic/programs/[code]` | admin, sysadmin | write | agent.write |
| `academic.delete_regulations_code` | DELETE | `/api/academic/regulations/[code]` | admin, sysadmin | write | agent.write |
| `academic.delete_years_code` | DELETE | `/api/academic/years/[code]` | admin, sysadmin | write | agent.write |
| `academic.get_backups` | GET | `/api/academic/backups` | admin, sysadmin | sensitive_read | agent.read |
| `academic.get_branches` | GET | `/api/academic/branches` | admin, sysadmin | read | agent.read |
| `academic.get_catalogs` | GET | `/api/academic/catalogs` | student, faculty, hod, dean, oie, vice_principal, principal, admin, sysadmin | read | agent.read |
| `academic.get_courses` | GET | `/api/academic/courses` | admin, sysadmin | read | agent.read |
| `academic.get_deadlines` | GET | `/api/academic/deadlines` | student, faculty, staff, hod, dean, oie, vice_principal, principal, admin, sysadmin | read | agent.read |
| `academic.get_entry_modes` | GET | `/api/academic/entry-modes` | admin, sysadmin | read | agent.read |
| `academic.get_programs` | GET | `/api/academic/programs` | admin, sysadmin | read | agent.read |
| `academic.get_regulations` | GET | `/api/academic/regulations` | admin, sysadmin | read | agent.read |
| `academic.get_students_id_history` | GET | `/api/academic/students/[id]/history` | faculty, hod, dean, oie, vice_principal, principal, admin, sysadmin | read | agent.read |
| `academic.get_years` | GET | `/api/academic/years` | admin, sysadmin | read | agent.read |
| `academic.update_branches_code` | PATCH | `/api/academic/branches/[code]` | admin, sysadmin | write | agent.write |
| `academic.update_catalogs` | PATCH | `/api/academic/catalogs` | admin, sysadmin, principal, oie | write | agent.write |
| `academic.update_deadlines` | PATCH | `/api/academic/deadlines` | hod, dean, oie, vice_principal, principal, admin, sysadmin | write | agent.write |
| `academic.update_programs_code` | PATCH | `/api/academic/programs/[code]` | admin, sysadmin | write | agent.write |
| `academic.update_years_code` | PATCH | `/api/academic/years/[code]` | admin, sysadmin | write | agent.write |

### `academic-automation` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `academic_automation.create_academic_automation` | POST | `/api/academic-automation` | authenticated | write | agent.propose |
| `academic_automation.get_academic_automation` | GET | `/api/academic-automation` | admin+sysadmin *(default)* | read | agent.read |

### `academic-status` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `academic_status.create_academic_status` | POST | `/api/academic-status` | hod, dean, principal, vice_principal, chief_warden, admin, sysadmin | write | agent.propose |
| `academic_status.create_pending` | POST | `/api/academic-status/pending` | APPROVER_ROLES | write | agent.propose |
| `academic_status.get_academic_status` | GET | `/api/academic-status` | hod, admin, sysadmin | read | agent.read |
| `academic_status.get_pending` | GET | `/api/academic-status/pending` | APPROVER_ROLES | read | agent.read |

### `access-requests` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `access_requests.create_access_requests` | POST | `/api/access-requests` | student, faculty, staff, operator, worker, hod, supervisor, principal, admin, sysadmin | write | agent.propose |
| `access_requests.create_id_decide` | POST | `/api/access-requests/[id]/decide` | admin, sysadmin, principal | write | agent.propose |
| `access_requests.get_access_requests` | GET | `/api/access-requests` | student, faculty, staff, operator, worker, hod, supervisor, principal, admin, sysadmin | read | agent.read |

### `achievements` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `achievements.create_award` | POST | `/api/achievements/award` | faculty, hod, dean, principal, admin, sysadmin | write | agent.propose |
| `achievements.create_id_share` | POST | `/api/achievements/[id]/share` | student, admin, sysadmin | write | agent.propose |
| `achievements.get_me` | GET | `/api/achievements/me` | student, admin, sysadmin | read | agent.read |
| `achievements.get_share_token` | GET | `/api/achievements/share/[token]` | student, faculty, hod, dean, principal, admin, sysadmin | sensitive_read | agent.read |
| `achievements.get_templates` | GET | `/api/achievements/templates` | student, faculty, hod, dean, principal, admin, sysadmin | read | agent.read |

### `actions` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `actions.create_actions` | POST | `/api/actions` | authenticated | write | agent.propose |

### `activity` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `activity.create_authority_add` | POST | `/api/activity/authority-add` | hod, faculty, deputy_warden, dean, admin, sysadmin | write | agent.propose |
| `activity.create_me_archive` | POST | `/api/activity/me/archive` | student, admin, sysadmin | write | agent.propose |
| `activity.create_me_id_read` | POST | `/api/activity/me/[id]/read` | student, admin, sysadmin | write | agent.propose |
| `activity.get_me` | GET | `/api/activity/me` | student, admin, sysadmin | read | agent.read |
| `activity.get_me_summary` | GET | `/api/activity/me/summary` | student, admin, sysadmin | read | agent.read |

### `admin` — 372 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `admin.create_academic_automation` | POST | `/api/admin/academic-automation` | authenticated | write | agent.propose |
| `admin.create_academic_config_bulk_commit` | POST | `/api/admin/academic-config/bulk/commit` | admin, sysadmin | write | agent.propose |
| `admin.create_academic_config_bulk_validate` | POST | `/api/admin/academic-config/bulk/validate` | admin, sysadmin | write | agent.propose |
| `admin.create_achievements_verify` | POST | `/api/admin/achievements/verify` | admin, sysadmin | write | agent.propose |
| `admin.create_actions` | POST | `/api/admin/actions` | authenticated | write | agent.propose |
| `admin.create_alerts` | POST | `/api/admin/alerts` | authenticated | write | agent.propose |
| `admin.create_alerts_id_actions` | POST | `/api/admin/alerts/[id]/actions` | authenticated | write | agent.propose |
| `admin.create_alerts_rules` | POST | `/api/admin/alerts/rules` | sysadmin | write | agent.propose |
| `admin.create_alumni` | POST | `/api/admin/alumni` | authenticated | write | agent.propose |
| `admin.create_analytics` | POST | `/api/admin/analytics` | authenticated | write | agent.propose |
| `admin.create_analytics_report` | POST | `/api/admin/analytics/report` | admin, sysadmin | write | agent.propose |
| `admin.create_announcements` | POST | `/api/admin/announcements` | admin, sysadmin | write | agent.propose |
| `admin.create_anti_ragging_config` | POST | `/api/admin/anti-ragging-config` | authenticated | write | agent.propose |
| `admin.create_assignment_tree` | POST | `/api/admin/assignment-tree` | authenticated | write | agent.propose |
| `admin.create_attendance` | POST | `/api/admin/attendance` | authenticated | write | agent.propose |
| `admin.create_attendance_bulk_import` | POST | `/api/admin/attendance/bulk-import` | authenticated | write | agent.propose |
| `admin.create_auto_assign_apply` | POST | `/api/admin/auto-assign/apply` | admin, sysadmin | write | agent.propose |
| `admin.create_backup` | POST | `/api/admin/backup` | sysadmin | write | agent.propose |
| `admin.create_backup_verify` | POST | `/api/admin/backup/verify` | sysadmin | write | agent.propose |
| `admin.create_branches` | POST | `/api/admin/branches` | admin, sysadmin | write | agent.propose |
| `admin.create_cases` | POST | `/api/admin/cases` | authenticated | write | agent.propose |
| `admin.create_circulars` | POST | `/api/admin/circulars` | authenticated | write | agent.propose |
| `admin.create_class_sections` | POST | `/api/admin/class-sections` | admin, sysadmin | write | agent.propose |
| `admin.create_classes` | POST | `/api/admin/classes` | authenticated | write | agent.propose |
| `admin.create_complaints_categories` | POST | `/api/admin/complaints/categories` | authenticated | write | agent.propose |
| `admin.create_complaints_chains` | POST | `/api/admin/complaints/chains` | authenticated | write | agent.propose |
| `admin.create_compliance_anonymize` | POST | `/api/admin/compliance/anonymize` | sysadmin | write | agent.propose |
| `admin.create_compliance_export` | POST | `/api/admin/compliance/export` | sysadmin | write | agent.propose |
| `admin.create_config_roll_formats` | POST | `/api/admin/config/roll-formats` | authenticated | write | agent.propose |
| `admin.create_config_roll_formats_test` | POST | `/api/admin/config/roll-formats/test` | authenticated | write | agent.propose |
| `admin.create_consent_overrides` | POST | `/api/admin/consent/overrides` | admin, sysadmin | write | agent.propose |
| `admin.create_curricula` | POST | `/api/admin/curricula` | admin, sysadmin | write | agent.propose |
| `admin.create_curricula_parse_pdf` | POST | `/api/admin/curricula/parse-pdf` | admin, sysadmin | write | agent.propose |
| `admin.create_curriculum` | POST | `/api/admin/curriculum` | sysadmin, admin, hod, principal | write | agent.propose |
| `admin.create_curriculum_import` | POST | `/api/admin/curriculum/import` | sysadmin, admin, hod, principal | write | agent.propose |
| `admin.create_delegation_rules` | POST | `/api/admin/delegation-rules` | authenticated | write | agent.propose |
| `admin.create_departments` | POST | `/api/admin/departments` | sysadmin, admin | write | agent.propose |
| `admin.create_departments_bulk_commit` | POST | `/api/admin/departments/bulk/commit` | admin, sysadmin | write | agent.propose |
| `admin.create_departments_bulk_validate` | POST | `/api/admin/departments/bulk/validate` | admin, sysadmin | write | agent.propose |
| `admin.create_departments_id_hod` | POST | `/api/admin/departments/[id]/hod` | sysadmin, admin | write | agent.propose |
| `admin.create_deployments` | POST | `/api/admin/deployments` | admin, sysadmin | write | agent.propose |
| `admin.create_equivalency_maps` | POST | `/api/admin/equivalency-maps` | admin, sysadmin | write | agent.propose |
| `admin.create_exam_schedule` | POST | `/api/admin/exam-schedule` | admin, sysadmin | write | agent.propose |
| `admin.create_exceptions_id` | POST | `/api/admin/exceptions/[id]` | admin, sysadmin | write | agent.propose |
| `admin.create_exceptions_id_resolve` | POST | `/api/admin/exceptions/[id]/resolve` | admin, sysadmin | write | agent.propose |
| `admin.create_export` | POST | `/api/admin/export` | sysadmin, admin | write | agent.propose |
| `admin.create_external_mcp_clients` | POST | `/api/admin/external-mcp/clients` | authenticated | write | agent.propose |
| `admin.create_external_mcp_kill_switch` | POST | `/api/admin/external-mcp/kill-switch` | authenticated | write | agent.propose |
| `admin.create_faculty_wirings` | POST | `/api/admin/faculty-wirings` | sysadmin, admin, hod, principal | write | agent.propose |
| `admin.create_gates` | POST | `/api/admin/gates` | authenticated | write | agent.propose |
| `admin.create_gates_schedule` | POST | `/api/admin/gates/schedule` | authenticated | write | agent.propose |
| `admin.create_generic` | POST | `/api/admin/generic` | authenticated | write | agent.propose |
| `admin.create_hod_alerts` | POST | `/api/admin/hod-alerts` | admin, sysadmin | write | agent.propose |
| `admin.create_holidays` | POST | `/api/admin/holidays` | authenticated | write | agent.propose |
| `admin.create_holidays_bulk_commit` | POST | `/api/admin/holidays/bulk/commit` | authenticated | write | agent.propose |
| `admin.create_holidays_bulk_validate` | POST | `/api/admin/holidays/bulk/validate` | authenticated | write | agent.propose |
| `admin.create_imports_staff_commit` | POST | `/api/admin/imports/staff/commit` | sysadmin, admin, hod, principal | write | agent.propose |
| `admin.create_imports_staff_validate` | POST | `/api/admin/imports/staff/validate` | sysadmin, admin, hod, principal | write | agent.propose |
| `admin.create_imports_students_commit` | POST | `/api/admin/imports/students/commit` | sysadmin, admin, hod | write | agent.propose |
| `admin.create_imports_students_validate` | POST | `/api/admin/imports/students/validate` | sysadmin, admin | write | agent.propose |
| `admin.create_jobs_id_run` | POST | `/api/admin/jobs/[id]/run` | sysadmin, admin | write | agent.propose |
| `admin.create_kb` | POST | `/api/admin/kb` | authenticated | write | agent.propose |
| `admin.create_kb_documents` | POST | `/api/admin/kb/documents` | admin, sysadmin | write | agent.propose |
| `admin.create_ldap_sync` | POST | `/api/admin/ldap/sync` | sysadmin | write | agent.propose |
| `admin.create_lockdown` | POST | `/api/admin/lockdown` | CREATE_ROLES | write | agent.propose |
| `admin.create_lockdown_drill` | POST | `/api/admin/lockdown/drill` | admin, sysadmin, supervisor, principal | write | agent.propose |
| `admin.create_maintenance` | POST | `/api/admin/maintenance` | sysadmin, admin | write | agent.propose |
| `admin.create_manual_binding_activate` | POST | `/api/admin/manual-binding/activate` | admin, sysadmin | write | agent.propose |
| `admin.create_mentor_groups` | POST | `/api/admin/mentor-groups` | sysadmin, admin, hod, faculty, principal | write | agent.propose |
| `admin.create_mentor_groups_auto_assign` | POST | `/api/admin/mentor-groups/auto-assign` | sysadmin, admin, hod, faculty, principal | write | agent.propose |
| `admin.create_mess_analytics` | POST | `/api/admin/mess/analytics` | authenticated | write | agent.propose |
| `admin.create_mess_days` | POST | `/api/admin/mess/days` | authenticated | write | agent.propose |
| `admin.create_mess_finalize` | POST | `/api/admin/mess-finalize` | authenticated | write | agent.propose |
| `admin.create_mess_items` | POST | `/api/admin/mess/items` | authenticated | write | agent.propose |
| `admin.create_mess_today` | POST | `/api/admin/mess/today` | authenticated | write | agent.propose |
| `admin.create_notifications` | POST | `/api/admin/notifications` | sysadmin, admin | write | agent.propose |
| `admin.create_occupancy` | POST | `/api/admin/occupancy` | authenticated | write | agent.propose |
| `admin.create_ops` | POST | `/api/admin/ops` | authenticated | write | agent.propose |
| `admin.create_parents` | POST | `/api/admin/parents` | authenticated | write | agent.propose |
| `admin.create_passes` | POST | `/api/admin/passes` | authenticated | write | agent.propose |
| `admin.create_platform_feature_flags` | POST | `/api/admin/platform/feature-flags` | sysadmin, admin | write | agent.propose |
| `admin.create_profile` | POST | `/api/admin/profile` | authenticated | write | agent.propose |
| `admin.create_profile_appearance` | POST | `/api/admin/profile/appearance` | authenticated | write | agent.propose |
| `admin.create_profile_personal` | POST | `/api/admin/profile/personal` | authenticated | write | agent.propose |
| `admin.create_profile_security` | POST | `/api/admin/profile/security` | authenticated | write | agent.propose |
| `admin.create_promotions` | POST | `/api/admin/promotions` | sysadmin, admin | write | agent.propose |
| `admin.create_registrations_verify` | POST | `/api/admin/registrations/verify` | oie, admin, sysadmin | write | agent.propose |
| `admin.create_regulations_clone` | POST | `/api/admin/regulations/clone` | admin, sysadmin | write | agent.propose |
| `admin.create_reports` | POST | `/api/admin/reports` | admin, sysadmin | write | agent.propose |
| `admin.create_retention_run` | POST | `/api/admin/retention/run` | sysadmin | write | agent.propose |
| `admin.create_role_requests` | POST | `/api/admin/role-requests` | ADMIN_ROLES | write | agent.propose |
| `admin.create_roles` | POST | `/api/admin/roles` | authenticated | write | agent.propose |
| `admin.create_roles_delegate` | POST | `/api/admin/roles/delegate` | admin, sysadmin | write | agent.propose |
| `admin.create_roles_delegate_id_revoke` | POST | `/api/admin/roles/delegate/[id]/revoke` | admin, sysadmin | write | agent.propose |
| `admin.create_roster_override` | POST | `/api/admin/roster/override` | hod, principal, admin, sysadmin | write | agent.propose |
| `admin.create_roster_rebalance` | POST | `/api/admin/roster/rebalance` | admin, sysadmin, hod, principal | write | agent.propose |
| `admin.create_rosters_assign` | POST | `/api/admin/rosters/assign` | admin, sysadmin | write | agent.propose |
| `admin.create_scheduling` | POST | `/api/admin/scheduling` | ALLOWED | write | agent.propose |
| `admin.create_scheduling_apply` | POST | `/api/admin/scheduling/apply` | admin, sysadmin | write | agent.propose |
| `admin.create_security_ip_allowlist` | POST | `/api/admin/security/ip-allowlist` | sysadmin | write | agent.propose |
| `admin.create_security_lockout` | POST | `/api/admin/security/lockout` | sysadmin | write | agent.propose |
| `admin.create_settings` | POST | `/api/admin/settings` | sysadmin, admin | write | agent.propose |
| `admin.create_shifts` | POST | `/api/admin/shifts` | admin, sysadmin | write | agent.propose |
| `admin.create_sms_compose` | POST | `/api/admin/sms/compose` | admin, sysadmin | write | agent.propose |
| `admin.create_sms_queue_id_retry` | POST | `/api/admin/sms/queue/[id]/retry` | admin, sysadmin | write | agent.propose |
| `admin.create_staff` | POST | `/api/admin/staff` | authenticated | write | agent.propose |
| `admin.create_staff_harness` | POST | `/api/admin/staff/harness` | staff | write | agent.propose |
| `admin.create_staff_id_escalation` | POST | `/api/admin/staff/[id]/escalation` | authenticated | write | agent.propose |
| `admin.create_staff_verify` | POST | `/api/admin/staff/verify` | staff | write | agent.propose |
| `admin.create_steward_circulars_issue_or_recall` | POST | `/api/admin/steward/circulars/issue-or-recall` | admin | write | agent.propose |
| `admin.create_steward_delegates_activate` | POST | `/api/admin/steward/delegates/activate` | admin | write | agent.propose |
| `admin.create_steward_drafts_lint_and_submit` | POST | `/api/admin/steward/drafts/lint-and-submit` | admin | write | agent.propose |
| `admin.create_steward_harness` | POST | `/api/admin/steward/harness` | admin | write | agent.propose |
| `admin.create_student_representatives` | POST | `/api/admin/student-representatives` | admin+sysadmin *(default)* | write | agent.propose |
| `admin.create_students` | POST | `/api/admin/students` | authenticated | write | agent.propose |
| `admin.create_students_import` | POST | `/api/admin/students/import` | authenticated | write | agent.propose |
| `admin.create_subjects` | POST | `/api/admin/subjects` | authenticated | write | agent.propose |
| `admin.create_support` | POST | `/api/admin/support` | authenticated | write | agent.propose |
| `admin.create_support_tickets_id_comments` | POST | `/api/admin/support/tickets/[id]/comments` | admin, sysadmin, operator | write | agent.propose |
| `admin.create_test` | POST | `/api/admin/test` | authenticated | write | agent.propose |
| `admin.create_timetable_allocate` | POST | `/api/admin/timetable/allocate` | TIMETABLE_MANAGE_ROLES | write | agent.propose |
| `admin.create_timetable_entries` | POST | `/api/admin/timetable/entries` | TIMETABLE_MANAGE_ROLES | write | agent.propose |
| `admin.create_timetable_publish` | POST | `/api/admin/timetable/publish` | TIMETABLE_MANAGE_ROLES | write | agent.propose |
| `admin.create_timetable_request_change` | POST | `/api/admin/timetable/request-change` | TIMETABLE_VIEW_ROLES | write | agent.propose |
| `admin.create_timetable_slots` | POST | `/api/admin/timetable-slots` | sysadmin, admin, hod, principal | write | agent.propose |
| `admin.create_timetable_template` | POST | `/api/admin/timetable/template` | TIMETABLE_MANAGE_ROLES | write | agent.propose |
| `admin.create_ueba` | POST | `/api/admin/ueba` | sysadmin | write | agent.propose |
| `admin.create_users` | POST | `/api/admin/users` | authenticated | write | agent.propose |
| `admin.create_users_bulk_commit` | POST | `/api/admin/users/bulk/commit` | authenticated | write | agent.propose |
| `admin.create_users_bulk_validate` | POST | `/api/admin/users/bulk/validate` | authenticated | write | agent.propose |
| `admin.create_users_id_enrollment_code` | POST | `/api/admin/users/[id]/enrollment-code` | admin, sysadmin | write | agent.propose |
| `admin.create_users_id_mobile_enrollment` | POST | `/api/admin/users/[id]/mobile-enrollment` | admin, sysadmin | write | agent.propose |
| `admin.create_users_id_reset_password` | POST | `/api/admin/users/[id]/reset-password` | authenticated | write | agent.propose |
| `admin.create_users_id_roles` | POST | `/api/admin/users/[id]/roles` | admin, sysadmin | write | agent.propose |
| `admin.create_visitors` | POST | `/api/admin/visitors` | authenticated | write | agent.propose |
| `admin.create_visitors_id` | POST | `/api/admin/visitors/[id]` | authenticated | write | agent.propose |
| `admin.create_workers` | POST | `/api/admin/workers` | authenticated | write | agent.propose |
| `admin.create_workforce_attendance` | POST | `/api/admin/workforce/attendance` | ...ROLES | write | agent.propose |
| `admin.delete_announcements_id` | DELETE | `/api/admin/announcements/[id]` | authenticated | write | agent.write |
| `admin.delete_delegation_rules_id` | DELETE | `/api/admin/delegation-rules/[id]` | authenticated | write | agent.write |
| `admin.delete_departments` | DELETE | `/api/admin/departments` | sysadmin, admin | write | agent.write |
| `admin.delete_holidays` | DELETE | `/api/admin/holidays` | authenticated | write | agent.write |
| `admin.delete_lockdown` | DELETE | `/api/admin/lockdown` | LIFT_ROLES | write | agent.write |
| `admin.delete_maintenance` | DELETE | `/api/admin/maintenance` | sysadmin, admin | write | agent.write |
| `admin.delete_notifications` | DELETE | `/api/admin/notifications` | sysadmin, admin | write | agent.write |
| `admin.delete_settings` | DELETE | `/api/admin/settings` | sysadmin, admin | write | agent.write |
| `admin.delete_shifts` | DELETE | `/api/admin/shifts` | admin, sysadmin | write | agent.write |
| `admin.delete_sms_queue_id` | DELETE | `/api/admin/sms/queue/[id]` | admin, sysadmin | write | agent.write |
| `admin.delete_student_representatives_id` | DELETE | `/api/admin/student-representatives/[id]` | admin+sysadmin *(default)* | write | agent.write |
| `admin.delete_subjects` | DELETE | `/api/admin/subjects` | authenticated | write | agent.write |
| `admin.delete_timetable_entries_id` | DELETE | `/api/admin/timetable/entries/[id]` | TIMETABLE_MANAGE_ROLES | write | agent.write |
| `admin.delete_users_enrollment_codes_id` | DELETE | `/api/admin/users/enrollment-codes/[id]` | admin, sysadmin | write | agent.write |
| `admin.get_academic` | GET | `/api/admin/academic` | admin, sysadmin | read | agent.read |
| `admin.get_academic_automation` | GET | `/api/admin/academic-automation` | admin, sysadmin | read | agent.read |
| `admin.get_academic_config_template` | GET | `/api/admin/academic-config/template` | admin, sysadmin | read | agent.read |
| `admin.get_access_overview` | GET | `/api/admin/access/overview` | sysadmin, admin | read | agent.read |
| `admin.get_alerts` | GET | `/api/admin/alerts` | admin, sysadmin | read | agent.read |
| `admin.get_alerts_id` | GET | `/api/admin/alerts/[id]` | admin, sysadmin | read | agent.read |
| `admin.get_alerts_overview` | GET | `/api/admin/alerts/overview` | sysadmin, admin | read | agent.read |
| `admin.get_alerts_rules` | GET | `/api/admin/alerts/rules` | sysadmin, admin | read | agent.read |
| `admin.get_alerts_runbooks_overview` | GET | `/api/admin/alerts/runbooks/overview` | sysadmin, admin | read | agent.read |
| `admin.get_alerts_safety_overview` | GET | `/api/admin/alerts/safety/overview` | sysadmin, admin | read | agent.read |
| `admin.get_allocation_windows` | GET | `/api/admin/allocation-windows` | admin, sysadmin | read | agent.read |
| `admin.get_alumni` | GET | `/api/admin/alumni` | admin, sysadmin | read | agent.read |
| `admin.get_alumni_overview` | GET | `/api/admin/alumni/overview` | sysadmin, admin | read | agent.read |
| `admin.get_analytics` | GET | `/api/admin/analytics` | admin, sysadmin | read | agent.read |
| `admin.get_analytics_alyze` | GET | `/api/admin/analytics/alyze` | admin, principal, vice_principal, sysadmin, supervisor, hod | read | agent.read |
| `admin.get_analytics_live` | GET | `/api/admin/analytics/live` | admin, sysadmin | read | agent.read |
| `admin.get_analytics_report` | GET | `/api/admin/analytics/report` | admin, sysadmin | read | agent.read |
| `admin.get_analytics_users_engagement` | GET | `/api/admin/analytics/users/engagement` | admin, sysadmin | read | agent.read |
| `admin.get_analytics_users_inactive` | GET | `/api/admin/analytics/users/inactive` | admin, sysadmin | read | agent.read |
| `admin.get_analytics_users_trends` | GET | `/api/admin/analytics/users/trends` | admin, sysadmin | read | agent.read |
| `admin.get_announcements` | GET | `/api/admin/announcements` | admin, sysadmin | read | agent.read |
| `admin.get_announcements_id` | GET | `/api/admin/announcements/[id]` | admin, sysadmin | read | agent.read |
| `admin.get_anti_ragging_alert_config` | GET | `/api/admin/anti-ragging-alert-config` | admin+sysadmin *(default)* | read | agent.read |
| `admin.get_anti_ragging_config` | GET | `/api/admin/anti-ragging-config` | admin, sysadmin | read | agent.read |
| `admin.get_approval_password_status_user_d` | GET | `/api/admin/approval-password-status/[userId]` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `admin.get_assignment_tree` | GET | `/api/admin/assignment-tree` | admin, sysadmin | read | agent.read |
| `admin.get_attendance` | GET | `/api/admin/attendance` | admin, sysadmin | read | agent.read |
| `admin.get_attendance_activity` | GET | `/api/admin/attendance/activity` | admin, sysadmin, principal, vice_principal, supervisor | read | agent.read |
| `admin.get_attendance_bulk_import` | GET | `/api/admin/attendance/bulk-import` | admin, sysadmin | read | agent.read |
| `admin.get_attendance_calendar` | GET | `/api/admin/attendance/calendar` | admin, sysadmin, principal, vice_principal, supervisor | read | agent.read |
| `admin.get_attendance_roster` | GET | `/api/admin/attendance/roster` | admin, sysadmin, principal, vice_principal, supervisor | read | agent.read |
| `admin.get_attendance_summary` | GET | `/api/admin/attendance/summary` | admin, sysadmin, principal, vice_principal, supervisor | read | agent.read |
| `admin.get_audit` | GET | `/api/admin/audit` | admin, sysadmin | sensitive_read | agent.read |
| `admin.get_audit_export` | GET | `/api/admin/audit/export` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `admin.get_audit_logs` | GET | `/api/admin/audit-logs` | admin, sysadmin | sensitive_read | agent.read |
| `admin.get_audit_stats` | GET | `/api/admin/audit/stats` | admin, sysadmin | sensitive_read | agent.read |
| `admin.get_automation_deployments_overview` | GET | `/api/admin/automation/deployments/overview` | sysadmin, admin | read | agent.read |
| `admin.get_automation_jobs_overview` | GET | `/api/admin/automation/jobs/overview` | sysadmin, admin | read | agent.read |
| `admin.get_automation_maintenance_overview` | GET | `/api/admin/automation/maintenance/overview` | sysadmin, admin | read | agent.read |
| `admin.get_backup` | GET | `/api/admin/backup` | admin, sysadmin | sensitive_read | agent.read |
| `admin.get_backup_stats` | GET | `/api/admin/backup/stats` | sysadmin, admin | sensitive_read | agent.read |
| `admin.get_backup_verify` | GET | `/api/admin/backup/verify` | sysadmin | sensitive_read | agent.read |
| `admin.get_branches` | GET | `/api/admin/branches` | admin, sysadmin | read | agent.read |
| `admin.get_cases` | GET | `/api/admin/cases` | admin, sysadmin | read | agent.read |
| `admin.get_categories` | GET | `/api/admin/categories` | sysadmin, admin, principal, supervisor | read | agent.read |
| `admin.get_cejos` | GET | `/api/admin/cejos` | sysadmin | read | agent.read |
| `admin.get_circulars` | GET | `/api/admin/circulars` | admin, sysadmin | read | agent.read |
| `admin.get_class_assignments` | GET | `/api/admin/class-assignments` | admin, sysadmin, hod | read | agent.read |
| `admin.get_classes` | GET | `/api/admin/classes` | admin, sysadmin | read | agent.read |
| `admin.get_complaint_categories` | GET | `/api/admin/complaint-categories` | admin+sysadmin *(default)* | read | agent.read |
| `admin.get_complaints_categories` | GET | `/api/admin/complaints/categories` | admin, sysadmin | read | agent.read |
| `admin.get_complaints_chains` | GET | `/api/admin/complaints/chains` | admin, sysadmin | read | agent.read |
| `admin.get_compliance_report` | GET | `/api/admin/compliance/report` | admin, sysadmin, principal, dean, oie | sensitive_read | agent.read |
| `admin.get_config_center_overview` | GET | `/api/admin/config-center/overview` | sysadmin, admin | read | agent.read |
| `admin.get_config_roll_formats` | GET | `/api/admin/config/roll-formats` | admin, sysadmin | read | agent.read |
| `admin.get_consent_overrides` | GET | `/api/admin/consent/overrides` | admin, sysadmin | read | agent.read |
| `admin.get_consent_stats` | GET | `/api/admin/consent/stats` | ALLOWED | read | agent.read |
| `admin.get_dashboard` | GET | `/api/admin/dashboard` | admin, sysadmin | read | agent.read |
| `admin.get_data_overview` | GET | `/api/admin/data/overview` | sysadmin, admin | read | agent.read |
| `admin.get_delegation_rules` | GET | `/api/admin/delegation-rules` | admin+sysadmin *(default)* | read | agent.read |
| `admin.get_departments` | GET | `/api/admin/departments` | sysadmin, admin | read | agent.read |
| `admin.get_departments_id` | GET | `/api/admin/departments/[id]` | sysadmin, admin | read | agent.read |
| `admin.get_departments_id_hod` | GET | `/api/admin/departments/[id]/hod` | sysadmin, admin | read | agent.read |
| `admin.get_deployments_overview` | GET | `/api/admin/deployments/overview` | sysadmin, admin | read | agent.read |
| `admin.get_device_settings` | GET | `/api/admin/device-settings` | sysadmin, admin | read | agent.read |
| `admin.get_digital_twin` | GET | `/api/admin/digital-twin` | admin, sysadmin | read | agent.read |
| `admin.get_disk_status` | GET | `/api/admin/disk-status` | sysadmin, admin | read | agent.read |
| `admin.get_equivalency_maps` | GET | `/api/admin/equivalency-maps` | admin, sysadmin | read | agent.read |
| `admin.get_exam_schedule` | GET | `/api/admin/exam-schedule` | admin, sysadmin, principal | read | agent.read |
| `admin.get_exams_timetable` | GET | `/api/admin/exams/timetable` | principal, admin, sysadmin, vice_principal, hod | read | agent.read |
| `admin.get_exceptions` | GET | `/api/admin/exceptions` | admin, sysadmin | read | agent.read |
| `admin.get_exceptions_id` | GET | `/api/admin/exceptions/[id]` | admin, sysadmin | read | agent.read |
| `admin.get_export` | GET | `/api/admin/export` | sysadmin, admin | read | agent.read |
| `admin.get_external_mcp_clients` | GET | `/api/admin/external-mcp/clients` | admin+sysadmin *(default)* | read | agent.read |
| `admin.get_external_mcp_kill_switch` | GET | `/api/admin/external-mcp/kill-switch` | admin+sysadmin *(default)* | read | agent.read |
| `admin.get_external_mcp_tools` | GET | `/api/admin/external-mcp/tools` | admin+sysadmin *(default)* | read | agent.read |
| `admin.get_faculty_tracking_monthly` | GET | `/api/admin/faculty-tracking/monthly` | admin, sysadmin, principal, hod | read | agent.read |
| `admin.get_faculty_wirings` | GET | `/api/admin/faculty-wirings` | sysadmin, admin, hod, faculty, principal | read | agent.read |
| `admin.get_gate_device_configuration` | GET | `/api/admin/gate-device-configuration` | admin, sysadmin | read | agent.read |
| `admin.get_gates` | GET | `/api/admin/gates` | admin, sysadmin | read | agent.read |
| `admin.get_gates_devices_overview` | GET | `/api/admin/gates/devices/overview` | sysadmin, admin | read | agent.read |
| `admin.get_gates_id` | GET | `/api/admin/gates/[id]` | sysadmin | read | agent.read |
| `admin.get_gates_schedule` | GET | `/api/admin/gates/schedule` | admin, sysadmin | read | agent.read |
| `admin.get_generic` | GET | `/api/admin/generic` | admin, sysadmin | read | agent.read |
| `admin.get_governance_audit_overview` | GET | `/api/admin/governance/audit/overview` | sysadmin, admin | sensitive_read | agent.read |
| `admin.get_governance_compliance_overview` | GET | `/api/admin/governance/compliance/overview` | sysadmin, admin | sensitive_read | agent.read |
| `admin.get_hod_alerts` | GET | `/api/admin/hod-alerts` | admin, sysadmin | read | agent.read |
| `admin.get_holidays` | GET | `/api/admin/holidays` | admin, sysadmin | read | agent.read |
| `admin.get_hostel_tickets` | GET | `/api/admin/hostel-tickets` | authenticated | read | agent.read |
| `admin.get_identity_people_overview` | GET | `/api/admin/identity/people/overview` | sysadmin, admin | read | agent.read |
| `admin.get_imports_history` | GET | `/api/admin/imports/history` | admin, sysadmin | read | agent.read |
| `admin.get_institutional_configuration` | GET | `/api/admin/institutional-configuration` | admin, sysadmin | read | agent.read |
| `admin.get_jobs` | GET | `/api/admin/jobs` | admin, sysadmin | read | agent.read |
| `admin.get_jobs_overview` | GET | `/api/admin/jobs/overview` | sysadmin, admin | read | agent.read |
| `admin.get_kb` | GET | `/api/admin/kb` | admin, sysadmin | read | agent.read |
| `admin.get_kiosk` | GET | `/api/admin/kiosk` | sysadmin | read | agent.read |
| `admin.get_lockdown` | GET | `/api/admin/lockdown` | READ_ROLES | sensitive_read | agent.read |
| `admin.get_lockdown_attempts` | GET | `/api/admin/lockdown/attempts` | sysadmin, admin, principal, supervisor, operator | sensitive_read | agent.read |
| `admin.get_maintenance` | GET | `/api/admin/maintenance` | sysadmin, admin | read | agent.read |
| `admin.get_maintenance_overview` | GET | `/api/admin/maintenance/overview` | sysadmin, admin | read | agent.read |
| `admin.get_mentor_groups` | GET | `/api/admin/mentor-groups` | sysadmin, admin, hod, faculty, principal | read | agent.read |
| `admin.get_mess_analytics` | GET | `/api/admin/mess/analytics` | admin, sysadmin | read | agent.read |
| `admin.get_mess_days` | GET | `/api/admin/mess/days` | admin, sysadmin | read | agent.read |
| `admin.get_mess_items` | GET | `/api/admin/mess/items` | admin, sysadmin | read | agent.read |
| `admin.get_mess_today` | GET | `/api/admin/mess/today` | admin, sysadmin | read | agent.read |
| `admin.get_navigation` | GET | `/api/admin/navigation` | admin, sysadmin | read | agent.read |
| `admin.get_notification_settings` | GET | `/api/admin/notification-settings` | admin, sysadmin | read | agent.read |
| `admin.get_notifications` | GET | `/api/admin/notifications` | sysadmin, admin | read | agent.read |
| `admin.get_occupancy` | GET | `/api/admin/occupancy` | admin, sysadmin | read | agent.read |
| `admin.get_ops` | GET | `/api/admin/ops` | admin, sysadmin | read | agent.read |
| `admin.get_overview` | GET | `/api/admin/overview` | sysadmin, admin | read | agent.read |
| `admin.get_parents` | GET | `/api/admin/parents` | admin, sysadmin | read | agent.read |
| `admin.get_passes` | GET | `/api/admin/passes` | admin, sysadmin | read | agent.read |
| `admin.get_people_id` | GET | `/api/admin/people/[id]` | admin, sysadmin, principal | read | agent.read |
| `admin.get_people_overview` | GET | `/api/admin/people/overview` | sysadmin, admin | read | agent.read |
| `admin.get_permission_policies` | GET | `/api/admin/permission-policies` | admin, sysadmin | read | agent.read |
| `admin.get_platform_feature_flags_overview` | GET | `/api/admin/platform/feature-flags/overview` | sysadmin, admin | read | agent.read |
| `admin.get_platform_integrations_overview` | GET | `/api/admin/platform/integrations/overview` | sysadmin, admin | read | agent.read |
| `admin.get_platform_notifications_overview` | GET | `/api/admin/platform/notifications/overview` | sysadmin, admin | read | agent.read |
| `admin.get_platform_reasons_overview` | GET | `/api/admin/platform/reasons/overview` | sysadmin, admin | read | agent.read |
| `admin.get_platform_system_overview` | GET | `/api/admin/platform/system/overview` | sysadmin, admin | read | agent.read |
| `admin.get_presence` | GET | `/api/admin/presence` | sysadmin, admin, principal, vice_principal, hod, supervisor, hostel_manager | read | agent.read |
| `admin.get_profile` | GET | `/api/admin/profile` | admin, sysadmin | read | agent.read |
| `admin.get_profile_appearance` | GET | `/api/admin/profile/appearance` | admin, sysadmin | read | agent.read |
| `admin.get_profile_personal` | GET | `/api/admin/profile/personal` | admin, sysadmin | read | agent.read |
| `admin.get_profile_security` | GET | `/api/admin/profile/security` | admin, sysadmin | sensitive_read | agent.read |
| `admin.get_promotions_overview` | GET | `/api/admin/promotions/overview` | sysadmin, admin | read | agent.read |
| `admin.get_reference_departments_overview` | GET | `/api/admin/reference/departments/overview` | sysadmin, admin | read | agent.read |
| `admin.get_reference_hostel_tickets_overview` | GET | `/api/admin/reference/hostel-tickets/overview` | sysadmin, admin | read | agent.read |
| `admin.get_regulations` | GET | `/api/admin/regulations` | admin, sysadmin | read | agent.read |
| `admin.get_reports` | GET | `/api/admin/reports` | admin, sysadmin | read | agent.read |
| `admin.get_retention_policies` | GET | `/api/admin/retention-policies` | sysadmin | sensitive_read | agent.read |
| `admin.get_role_requests` | GET | `/api/admin/role-requests` | ADMIN_ROLES | read | agent.read |
| `admin.get_roles` | GET | `/api/admin/roles` | admin, sysadmin | read | agent.read |
| `admin.get_roles_delegate` | GET | `/api/admin/roles/delegate` | admin, sysadmin | read | agent.read |
| `admin.get_rosters` | GET | `/api/admin/rosters` | admin, sysadmin, principal, vice_principal, hod | read | agent.read |
| `admin.get_safety_overview` | GET | `/api/admin/safety/overview` | sysadmin, admin | read | agent.read |
| `admin.get_scheduled_jobs` | GET | `/api/admin/scheduled-jobs` | sysadmin, admin | read | agent.read |
| `admin.get_scheduling` | GET | `/api/admin/scheduling` | ALLOWED | read | agent.read |
| `admin.get_scheduling_suggestions` | GET | `/api/admin/scheduling/suggestions` | admin, sysadmin | read | agent.read |
| `admin.get_security_lockout` | GET | `/api/admin/security/lockout` | sysadmin | sensitive_read | agent.read |
| `admin.get_security_password_policy` | GET | `/api/admin/security/password-policy` | sysadmin | sensitive_read | agent.read |
| `admin.get_security_stats` | GET | `/api/admin/security/stats` | sysadmin, admin, principal, operator, worker, supervisor | sensitive_read | agent.read |
| `admin.get_settings` | GET | `/api/admin/settings` | sysadmin, admin | read | agent.read |
| `admin.get_shifts` | GET | `/api/admin/shifts` | admin, sysadmin | read | agent.read |
| `admin.get_sms_queue` | GET | `/api/admin/sms/queue` | admin, sysadmin | read | agent.read |
| `admin.get_sms_queue_id` | GET | `/api/admin/sms/queue/[id]` | admin, sysadmin | read | agent.read |
| `admin.get_sms_stats` | GET | `/api/admin/sms/stats` | admin, sysadmin | read | agent.read |
| `admin.get_sms_templates` | GET | `/api/admin/sms/templates` | admin, sysadmin | read | agent.read |
| `admin.get_sms_templates_code` | GET | `/api/admin/sms/templates/[code]` | admin, sysadmin | read | agent.read |
| `admin.get_sso` | GET | `/api/admin/sso` | sysadmin | sensitive_read | agent.read |
| `admin.get_staff` | GET | `/api/admin/staff` | authenticated | read | agent.read |
| `admin.get_staff_state` | GET | `/api/admin/staff/state` | staff | read | agent.read |
| `admin.get_staff_tracking_monthly` | GET | `/api/admin/staff-tracking/monthly` | admin, sysadmin | read | agent.read |
| `admin.get_steward_state` | GET | `/api/admin/steward/state` | admin | read | agent.read |
| `admin.get_student_representatives` | GET | `/api/admin/student-representatives` | admin+sysadmin *(default)* | read | agent.read |
| `admin.get_students` | GET | `/api/admin/students` | admin, sysadmin | read | agent.read |
| `admin.get_students_import` | GET | `/api/admin/students/import` | admin, sysadmin | read | agent.read |
| `admin.get_students_ranking` | GET | `/api/admin/students/ranking` | admin, sysadmin | read | agent.read |
| `admin.get_subjects` | GET | `/api/admin/subjects` | admin, sysadmin | read | agent.read |
| `admin.get_support` | GET | `/api/admin/support` | admin, sysadmin | read | agent.read |
| `admin.get_support_tickets` | GET | `/api/admin/support/tickets` | sysadmin, admin | read | agent.read |
| `admin.get_support_tickets_id_comments` | GET | `/api/admin/support/tickets/[id]/comments` | admin, sysadmin, operator | read | agent.read |
| `admin.get_sustainability` | GET | `/api/admin/sustainability` | admin, sysadmin | read | agent.read |
| `admin.get_sustainability_history` | GET | `/api/admin/sustainability/history` | admin, sysadmin | read | agent.read |
| `admin.get_tables` | GET | `/api/admin/tables` | sysadmin, admin | read | agent.read |
| `admin.get_test` | GET | `/api/admin/test` | admin, sysadmin | read | agent.read |
| `admin.get_timetable_allocate` | GET | `/api/admin/timetable/allocate` | TIMETABLE_MANAGE_ROLES | read | agent.read |
| `admin.get_timetable_entries` | GET | `/api/admin/timetable/entries` | TIMETABLE_VIEW_ROLES | read | agent.read |
| `admin.get_timetable_lint` | GET | `/api/admin/timetable/lint` | TIMETABLE_VIEW_ROLES | read | agent.read |
| `admin.get_timetable_slots` | GET | `/api/admin/timetable-slots` | sysadmin, admin, hod, faculty, principal, student | read | agent.read |
| `admin.get_timetable_template` | GET | `/api/admin/timetable/template` | TIMETABLE_VIEW_ROLES | read | agent.read |
| `admin.get_ueba` | GET | `/api/admin/ueba` | sysadmin, admin | read | agent.read |
| `admin.get_users` | GET | `/api/admin/users` | sysadmin, admin | read | agent.read |
| `admin.get_users_enrollment_codes` | GET | `/api/admin/users/enrollment-codes` | admin, sysadmin | read | agent.read |
| `admin.get_users_id` | GET | `/api/admin/users/[id]` | admin, sysadmin | read | agent.read |
| `admin.get_users_id_roles` | GET | `/api/admin/users/[id]/roles` | admin, sysadmin | read | agent.read |
| `admin.get_visitors` | GET | `/api/admin/visitors` | admin, sysadmin | read | agent.read |
| `admin.get_visitors_id` | GET | `/api/admin/visitors/[id]` | admin, sysadmin | read | agent.read |
| `admin.get_worker_shifts_monthly` | GET | `/api/admin/worker-shifts/monthly` | admin, sysadmin | read | agent.read |
| `admin.get_workers` | GET | `/api/admin/workers` | admin, sysadmin | read | agent.read |
| `admin.get_workflow_configuration` | GET | `/api/admin/workflow-configuration` | admin, sysadmin | read | agent.read |
| `admin.get_workforce_attendance` | GET | `/api/admin/workforce/attendance` | ...ROLES | read | agent.read |
| `admin.update_alerts_rules` | PATCH | `/api/admin/alerts/rules` | sysadmin | write | agent.write |
| `admin.update_allocation_windows_id_toggle` | PATCH | `/api/admin/allocation-windows/[id]/toggle` | admin, sysadmin | write | agent.write |
| `admin.update_announcements_id` | PATCH | `/api/admin/announcements/[id]` | authenticated | write | agent.write |
| `admin.update_anti_ragging_alert_config` | PATCH | `/api/admin/anti-ragging-alert-config` | authenticated | write | agent.write |
| `admin.update_branch_regulation_bindings_branch_ode_regulation_ode_window` | PATCH | `/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window` | admin, sysadmin | write | agent.write |
| `admin.update_branches_code_assignment_mode` | PATCH | `/api/admin/branches/[code]/assignment-mode` | admin, sysadmin | write | agent.write |
| `admin.update_complaint_categories_code` | PATCH | `/api/admin/complaint-categories/[code]` | authenticated | write | agent.write |
| `admin.update_config_roll_formats` | PATCH | `/api/admin/config/roll-formats` | authenticated | write | agent.write |
| `admin.update_delegation_rules_id` | PATCH | `/api/admin/delegation-rules/[id]` | authenticated | write | agent.write |
| `admin.update_departments` | PATCH | `/api/admin/departments` | sysadmin, admin | write | agent.write |
| `admin.update_device_settings_id` | PATCH | `/api/admin/device-settings/[id]` | authenticated | write | agent.write |
| `admin.update_exam_schedule` | PATCH | `/api/admin/exam-schedule` | admin, sysadmin, hod, principal, exam_superintendent, oie | write | agent.write |
| `admin.update_external_mcp_clients` | PATCH | `/api/admin/external-mcp/clients` | authenticated | write | agent.write |
| `admin.update_faculty_wirings` | PATCH | `/api/admin/faculty-wirings` | sysadmin, admin, hod, principal | write | agent.write |
| `admin.update_gates_id` | PATCH | `/api/admin/gates/[id]` | sysadmin | write | agent.write |
| `admin.update_gates_schedule` | PATCH | `/api/admin/gates/schedule` | authenticated | write | agent.write |
| `admin.update_jobs_id` | PATCH | `/api/admin/jobs/[id]` | sysadmin, admin | write | agent.write |
| `admin.update_kiosk` | PATCH | `/api/admin/kiosk` | sysadmin | write | agent.write |
| `admin.update_lockdown` | PATCH | `/api/admin/lockdown` | principal | write | agent.write |
| `admin.update_maintenance` | PATCH | `/api/admin/maintenance` | sysadmin, admin | write | agent.write |
| `admin.update_mentor_groups` | PATCH | `/api/admin/mentor-groups` | sysadmin, admin, hod, faculty, principal | write | agent.write |
| `admin.update_notifications` | PATCH | `/api/admin/notifications` | sysadmin, admin | write | agent.write |
| `admin.update_platform_feature_flags_key` | PATCH | `/api/admin/platform/feature-flags/[key]` | sysadmin | write | agent.write |
| `admin.update_retention_policies` | PATCH | `/api/admin/retention-policies` | sysadmin | write | agent.write |
| `admin.update_role_requests_id` | PATCH | `/api/admin/role-requests/[id]` | admin, sysadmin | write | agent.write |
| `admin.update_security_password_policy` | PATCH | `/api/admin/security/password-policy` | sysadmin | write | agent.write |
| `admin.update_settings` | PATCH | `/api/admin/settings` | sysadmin, admin | write | agent.write |
| `admin.update_shifts` | PATCH | `/api/admin/shifts` | admin, sysadmin | write | agent.write |
| `admin.update_sms_templates_code` | PATCH | `/api/admin/sms/templates/[code]` | admin, sysadmin | write | agent.write |
| `admin.update_sso` | PATCH | `/api/admin/sso` | sysadmin | write | agent.write |
| `admin.update_subjects` | PATCH | `/api/admin/subjects` | authenticated | write | agent.write |
| `admin.update_support_tickets_id` | PATCH | `/api/admin/support/tickets/[id]` | sysadmin, admin | write | agent.write |
| `admin.update_timetable_allocate_id` | PATCH | `/api/admin/timetable/allocate/[id]` | TIMETABLE_MANAGE_ROLES | write | agent.write |
| `admin.update_timetable_entries_id` | PATCH | `/api/admin/timetable/entries/[id]` | TIMETABLE_MANAGE_ROLES | write | agent.write |
| `admin.update_timetable_slots` | PATCH | `/api/admin/timetable-slots` | sysadmin, admin, hod, principal | write | agent.write |
| `admin.update_users_id` | PATCH | `/api/admin/users/[id]` | authenticated | write | agent.write |
| `admin.update_windows_id` | PATCH | `/api/admin/windows/[id]` | sysadmin, admin, hod, principal | write | agent.write |

### `agent` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `agent.create_circular_workflow` | POST | `/api/agent/circular-workflow` | ...UNIVERSAL_ROLES, ...COMMITTEE_VIEWS | write | agent.propose |
| `agent.create_vision` | POST | `/api/agent/vision` | authenticated | write | agent.propose |
| `agent.get_llm_circuit` | GET | `/api/agent/llm-circuit` | authenticated | read | agent.read |
| `agent.get_manifests` | GET | `/api/agent/manifests` | TIER.APP | read | agent.read |

### `ai` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `ai.create_documents` | POST | `/api/ai/documents` | ROLES.STUDENT, ROLES.FACULTY, ROLES.ADMIN, ROLES.SYSADMIN, ROLES.PRINCIPAL | write | agent.propose |

### `alerts` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `alerts.create_alerts` | POST | `/api/alerts` | authenticated | write | agent.propose |
| `alerts.create_assign` | POST | `/api/alerts/assign` | sysadmin, admin, supervisor, principal | write | agent.propose |
| `alerts.get_alerts` | GET | `/api/alerts` | admin, sysadmin, supervisor, principal, vice_principal, dean, hod | read | agent.read |
| `alerts.get_id` | GET | `/api/alerts/[id]` | admin, sysadmin, supervisor, principal, vice_principal, dean, hod | read | agent.read |
| `alerts.update_id` | PATCH | `/api/alerts/[id]` | admin, sysadmin, principal | write | agent.write |

### `analytics` — 20 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `analytics.create_occupancy_retrain` | POST | `/api/analytics/occupancy/retrain` | admin, sysadmin | write | agent.propose |
| `analytics.create_predictions_retrain` | POST | `/api/analytics/predictions/retrain` | admin, sysadmin | write | agent.propose |
| `analytics.create_reports` | POST | `/api/analytics/reports` | sysadmin, admin | write | agent.propose |
| `analytics.create_reports_id_run` | POST | `/api/analytics/reports/[id]/run` | sysadmin, admin | write | agent.propose |
| `analytics.create_sustainability_retrain` | POST | `/api/analytics/sustainability/retrain` | admin, sysadmin | write | agent.propose |
| `analytics.create_traffic_retrain` | POST | `/api/analytics/traffic/retrain` | admin, sysadmin | write | agent.propose |
| `analytics.delete_reports_id` | DELETE | `/api/analytics/reports/[id]` | sysadmin, admin | write | agent.write |
| `analytics.get_advanced` | GET | `/api/analytics/advanced` | sysadmin, admin | read | agent.read |
| `analytics.get_campus` | GET | `/api/analytics/campus` | principal, vice_principal, admin, sysadmin, hod, supervisor, oie | read | agent.read |
| `analytics.get_daily` | GET | `/api/analytics/daily` | admin, sysadmin, operator | read | agent.read |
| `analytics.get_daily_stats` | GET | `/api/analytics/daily-stats` | admin, sysadmin | read | agent.read |
| `analytics.get_enhanced` | GET | `/api/analytics/enhanced` | admin, sysadmin | read | agent.read |
| `analytics.get_export` | GET | `/api/analytics/export` | admin, sysadmin | read | agent.read |
| `analytics.get_occupancy` | GET | `/api/analytics/occupancy` | admin, sysadmin, operator | read | agent.read |
| `analytics.get_predictions` | GET | `/api/analytics/predictions` | admin, sysadmin | read | agent.read |
| `analytics.get_predictions_history` | GET | `/api/analytics/predictions/history` | admin, sysadmin | read | agent.read |
| `analytics.get_reports` | GET | `/api/analytics/reports` | sysadmin, admin | read | agent.read |
| `analytics.get_sustainability` | GET | `/api/analytics/sustainability` | admin, sysadmin | read | agent.read |
| `analytics.get_traffic` | GET | `/api/analytics/traffic` | admin, sysadmin | read | agent.read |
| `analytics.get_visitors` | GET | `/api/analytics/visitors` | admin, sysadmin | read | agent.read |

### `announcements` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `announcements.create_id_dismiss` | POST | `/api/announcements/[id]/dismiss` | sysadmin, admin, operator, faculty, student, parent, principal, staff | write | agent.propose |
| `announcements.create_id_follow` | POST | `/api/announcements/[id]/follow` | authenticated | write | agent.propose |
| `announcements.delete_id` | DELETE | `/api/announcements/[id]` | authenticated | write | agent.write |
| `announcements.get_active` | GET | `/api/announcements/active` | sysadmin, admin, operator, faculty, student, parent, principal, staff | read | agent.read |
| `announcements.get_id_follow` | GET | `/api/announcements/[id]/follow` | admin+sysadmin *(default)* | read | agent.read |

### `anomalies` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `anomalies.create_id_action` | POST | `/api/anomalies/[id]/action` | authenticated | write | agent.propose |
| `anomalies.get_anomalies` | GET | `/api/anomalies` | admin+sysadmin *(default)* | read | agent.read |
| `anomalies.get_id` | GET | `/api/anomalies/[id]` | admin+sysadmin *(default)* | read | agent.read |

### `anti-ragging` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `anti_ragging.create_report` | POST | `/api/anti-ragging/report` | authenticated | write | agent.propose |
| `anti_ragging.get_cases` | GET | `/api/anti-ragging/cases` | admin+sysadmin *(default)* | read | agent.read |
| `anti_ragging.update_cases_id` | PATCH | `/api/anti-ragging/cases/[id]` | admin+sysadmin *(default)* | write | agent.write |

### `approver` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `approver.get_academics_department` | GET | `/api/approver/academics-department` | READ_ROLES | read | agent.read |
| `approver.get_decision_history` | GET | `/api/approver/decision-history` | authenticated | read | agent.read |
| `approver.update_academics_department` | PATCH | `/api/approver/academics-department` | HOD_EDIT_ROLES | write | agent.write |

### `assignments` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `assignments.create_assignment_d_bulk_grade` | POST | `/api/assignments/[assignmentId]/bulk-grade` | authenticated | write | agent.propose |
| `assignments.create_assignment_d_confirm_complete` | POST | `/api/assignments/[assignmentId]/confirm-complete` | authenticated | write | agent.propose |
| `assignments.create_assignment_d_submit` | POST | `/api/assignments/[assignmentId]/submit` | authenticated | write | agent.propose |
| `assignments.create_assignments` | POST | `/api/assignments` | authenticated | write | agent.propose |
| `assignments.get_assignments` | GET | `/api/assignments` | admin+sysadmin *(default)* | read | agent.read |
| `assignments.update_assignment_d_grade_student_d` | PATCH | `/api/assignments/[assignmentId]/grade/[studentId]` | authenticated | write | agent.write |

### `attachments` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `attachments.get_storage_status` | GET | `/api/attachments/storage-status` | admin+sysadmin *(default)* | read | agent.read |

### `attendance` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `attendance.create_condonation_id` | POST | `/api/attendance/condonation/[id]` | hod, principal, admin, sysadmin | write | agent.propose |
| `attendance.get_hierarchy` | GET | `/api/attendance/hierarchy` | admin+sysadmin *(default)* | read | agent.read |

### `attendance_records` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `attendance_records.create_attendance_records` | POST | `/api/attendance_records` | admin, sysadmin | write | agent.propose |
| `attendance_records.get_attendance_records` | GET | `/api/attendance_records` | admin, sysadmin, operator, faculty, principal, supervisor | read | agent.read |

### `attention` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `attention.get_queue` | GET | `/api/attention/queue` | ALL_ROLES | read | agent.read |
| `attention.get_timeline` | GET | `/api/attention/timeline` | ...ALL_ROLES | read | agent.read |

### `audit` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `audit.create_photo_capture` | POST | `/api/audit/photo-capture` | operator, admin, sysadmin | write | agent.propose |

### `autopilot` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `autopilot.get_waves` | GET | `/api/autopilot/waves` | TIER.APP | read | agent.read |

### `bot` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `bot.create_chat` | POST | `/api/bot/chat` | authenticated | write | agent.propose |
| `bot.create_feedback` | POST | `/api/bot/feedback` | authenticated | write | agent.propose |
| `bot.create_telegram_onboard_sweep` | POST | `/api/bot/telegram-onboard-sweep` | sysadmin, admin | write | agent.propose |
| `bot.create_telegram_sync` | POST | `/api/bot/telegram-sync` | sysadmin | write | agent.propose |
| `bot.create_telegram_verify` | POST | `/api/bot/telegram-verify` | **NONE** 🔴 | write | agent.propose |
| `bot.get_telegram_sync` | GET | `/api/bot/telegram-sync` | sysadmin | read | agent.read |

### `brand` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `brand.get_logo` | GET | `/api/brand/logo` | **NONE** 🔴 | read | agent.read |

### `calendar` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `calendar.get_me` | GET | `/api/calendar/me` | student, faculty, hod, admin, sysadmin | read | agent.read |
| `calendar.get_today` | GET | `/api/calendar/today` | **NONE** 🔴 | read | agent.read |

### `campus` — 17 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `campus.create_assistant` | POST | `/api/campus/assistant` | sysadmin, admin, operator, faculty, student, parent, principal, staff, supervisor, guardian, worker | write | agent.propose |
| `campus.create_communities` | POST | `/api/campus/communities` | admin, sysadmin | write | agent.propose |
| `campus.create_communities_id_join` | POST | `/api/campus/communities/[id]/join` | ...READ_ROLES | write | agent.propose |
| `campus.create_communities_id_leave` | POST | `/api/campus/communities/[id]/leave` | ...READ_ROLES | write | agent.propose |
| `campus.create_communities_id_moderate` | POST | `/api/campus/communities/[id]/moderate` | admin, sysadmin, faculty, student | write | agent.propose |
| `campus.create_communities_id_posts` | POST | `/api/campus/communities/[id]/posts` | ...READ_ROLES | write | agent.propose |
| `campus.create_communities_id_report` | POST | `/api/campus/communities/[id]/report` | ...READ_ROLES | write | agent.propose |
| `campus.create_goals` | POST | `/api/campus/goals` | authenticated | write | agent.propose |
| `campus.create_goals_id_complete` | POST | `/api/campus/goals/[id]/complete` | authenticated | write | agent.propose |
| `campus.get_achievements` | GET | `/api/campus/achievements` | authenticated | read | agent.read |
| `campus.get_communities` | GET | `/api/campus/communities` | ...READ_ROLES | read | agent.read |
| `campus.get_communities_id` | GET | `/api/campus/communities/[id]` | ...READ_ROLES | read | agent.read |
| `campus.get_communities_id_posts` | GET | `/api/campus/communities/[id]/posts` | ...READ_ROLES | read | agent.read |
| `campus.get_feed` | GET | `/api/campus/feed` | authenticated | read | agent.read |
| `campus.get_goals` | GET | `/api/campus/goals` | authenticated | read | agent.read |
| `campus.get_me` | GET | `/api/campus/me` | authenticated | read | agent.read |
| `campus.get_recap` | GET | `/api/campus/recap` | authenticated | read | agent.read |

### `campus-boundary` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `campus_boundary.get_campus_boundary` | GET | `/api/campus-boundary` | **NONE** 🔴 | read | agent.read |

### `campus-extra` — 16 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `campus_extra.create_calendar` | POST | `/api/campus-extra/calendar` | authenticated | write | agent.propose |
| `campus_extra.create_feedback` | POST | `/api/campus-extra/feedback` | authenticated | write | agent.propose |
| `campus_extra.create_handover` | POST | `/api/campus-extra/handover` | authenticated | write | agent.propose |
| `campus_extra.create_knowledge` | POST | `/api/campus-extra/knowledge` | authenticated | write | agent.propose |
| `campus_extra.create_saved_views` | POST | `/api/campus-extra/saved-views` | authenticated | write | agent.propose |
| `campus_extra.create_task_drafts` | POST | `/api/campus-extra/task-drafts` | authenticated | write | agent.propose |
| `campus_extra.delete_saved_views` | DELETE | `/api/campus-extra/saved-views` | authenticated | write | agent.write |
| `campus_extra.delete_task_drafts` | DELETE | `/api/campus-extra/task-drafts` | authenticated | write | agent.write |
| `campus_extra.get_analytics` | GET | `/api/campus-extra/analytics` | authenticated | read | agent.read |
| `campus_extra.get_calendar` | GET | `/api/campus-extra/calendar` | authenticated | read | agent.read |
| `campus_extra.get_feedback` | GET | `/api/campus-extra/feedback` | authenticated | read | agent.read |
| `campus_extra.get_handover` | GET | `/api/campus-extra/handover` | authenticated | read | agent.read |
| `campus_extra.get_knowledge` | GET | `/api/campus-extra/knowledge` | authenticated | read | agent.read |
| `campus_extra.get_portfolio` | GET | `/api/campus-extra/portfolio` | authenticated | read | agent.read |
| `campus_extra.get_saved_views` | GET | `/api/campus-extra/saved-views` | authenticated | read | agent.read |
| `campus_extra.get_task_drafts` | GET | `/api/campus-extra/task-drafts` | authenticated | read | agent.read |

### `campus-feed` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `campus_feed.create_drafts_id_publish` | POST | `/api/campus-feed/drafts/[id]/publish` | admin, principal, hod, dean, sysadmin | write | agent.propose |
| `campus_feed.create_id_dismiss` | POST | `/api/campus-feed/[id]/dismiss` | student, staff, faculty, hod, dean, principal, admin, sysadmin | write | agent.propose |
| `campus_feed.create_id_seen` | POST | `/api/campus-feed/[id]/seen` | student, staff, faculty, hod, dean, principal, admin, sysadmin | write | agent.propose |
| `campus_feed.create_ingest_pdf` | POST | `/api/campus-feed/ingest-pdf` | admin, principal, hod, dean, sysadmin | write | agent.propose |
| `campus_feed.get_me` | GET | `/api/campus-feed/me` | student, staff, faculty, hod, dean, principal, admin, sysadmin | read | agent.read |
| `campus_feed.get_me_summary` | GET | `/api/campus-feed/me/summary` | student, staff, faculty, hod, dean, principal, admin, sysadmin | read | agent.read |

### `caretaker` — 8 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `caretaker.create_mess_check_on` | POST | `/api/caretaker/mess/check-on` | caretaker, hostel_manager, admin, sysadmin | write | agent.propose |
| `caretaker.create_mess_presence` | POST | `/api/caretaker/mess/presence` | caretaker, hostel_manager, admin, sysadmin | write | agent.propose |
| `caretaker.create_mess_report` | POST | `/api/caretaker/mess/report` | caretaker, hostel_manager, admin, sysadmin | write | agent.propose |
| `caretaker.get_maintenance` | GET | `/api/caretaker/maintenance` | ...ROLES | read | agent.read |
| `caretaker.get_mess` | GET | `/api/caretaker/mess` | caretaker, hostel_manager, admin, sysadmin | read | agent.read |
| `caretaker.get_mess_presence` | GET | `/api/caretaker/mess/presence` | caretaker, hostel_manager, admin, sysadmin | read | agent.read |
| `caretaker.get_students` | GET | `/api/caretaker/students` | caretaker, hostel_manager, admin, sysadmin | read | agent.read |
| `caretaker.get_summary` | GET | `/api/caretaker/summary` | ...ROLES | read | agent.read |

### `cases` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `cases.create_cases` | POST | `/api/cases` | WRITE_ROLES | write | agent.propose |
| `cases.create_id` | POST | `/api/cases/[id]` | WRITE_ROLES | write | agent.propose |
| `cases.create_id_documents` | POST | `/api/cases/[id]/documents` | WRITE_ROLES | write | agent.propose |
| `cases.get_cases` | GET | `/api/cases` | admin+sysadmin *(default)* | read | agent.read |
| `cases.get_id` | GET | `/api/cases/[id]` | **NONE** 🔴 | read | agent.read |
| `cases.get_id_documents` | GET | `/api/cases/[id]/documents` | READ_ROLES | read | agent.read |

### `cejos` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `cejos.get_heartbeats` | GET | `/api/cejos/heartbeats` | admin+sysadmin *(default)* | read | agent.read |

### `chat` — 21 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `chat.create_announcements_dispatch` | POST | `/api/chat/announcements/dispatch` | ...SENDER_ROLES | write | agent.propose |
| `chat.create_announcements_prepare` | POST | `/api/chat/announcements/prepare` | ...SENDER_ROLES | write | agent.propose |
| `chat.create_doubts_doubt_d_reply` | POST | `/api/chat/doubts/[doubtId]/reply` | ...AUTHORITY_ROLES | write | agent.propose |
| `chat.create_doubts_doubt_d_route` | POST | `/api/chat/doubts/[doubtId]/route` | ...ALL_CHAT_ROLES | write | agent.propose |
| `chat.create_groups` | POST | `/api/chat/groups` | ...ALL_CHAT_ROLES | write | agent.propose |
| `chat.create_groups_group_d_doubts` | POST | `/api/chat/groups/[groupId]/doubts` | ...ALL_CHAT_ROLES | write | agent.propose |
| `chat.create_groups_group_d_messages` | POST | `/api/chat/groups/[groupId]/messages` | ...ALL_CHAT_ROLES | write | agent.propose |
| `chat.create_knowledge` | POST | `/api/chat/knowledge` | ...ALL_CHAT_ROLES | write | agent.propose |
| `chat.create_messages_message_d_noted` | POST | `/api/chat/messages/[messageId]/noted` | ...ALL_CHAT_ROLES | write | agent.propose |
| `chat.create_messages_message_d_reactions` | POST | `/api/chat/messages/[messageId]/reactions` | student, faculty, hod, admin, sysadmin, supervisor, oie, exam_superintendent, vice_principal, principal | write | agent.propose |
| `chat.create_messages_message_d_recall` | POST | `/api/chat/messages/[messageId]/recall` | ...RECALL_ROLES | write | agent.propose |
| `chat.create_messages_message_d_redact` | POST | `/api/chat/messages/[messageId]/redact` | ...ALL_CHAT_ROLES | write | agent.propose |
| `chat.get_capabilities` | GET | `/api/chat/capabilities` | ...ALL_ROLES | read | agent.read |
| `chat.get_groups` | GET | `/api/chat/groups` | ...ALL_CHAT_ROLES | read | agent.read |
| `chat.get_groups_group_d_doubts` | GET | `/api/chat/groups/[groupId]/doubts` | ...ALL_CHAT_ROLES | read | agent.read |
| `chat.get_groups_group_d_members` | GET | `/api/chat/groups/[groupId]/members` | ...STUDENT_HUB_ROLES, admin, sysadmin | read | agent.read |
| `chat.get_groups_group_d_messages` | GET | `/api/chat/groups/[groupId]/messages` | ...ALL_CHAT_ROLES | read | agent.read |
| `chat.get_groups_group_d_notifications` | GET | `/api/chat/groups/[groupId]/notifications` | student, admin, sysadmin | read | agent.read |
| `chat.get_knowledge` | GET | `/api/chat/knowledge` | ...ALL_CHAT_ROLES | read | agent.read |
| `chat.update_groups_group_d_notifications` | PATCH | `/api/chat/groups/[groupId]/notifications` | student, admin, sysadmin | write | agent.write |
| `chat.update_groups_group_d_settings` | PATCH | `/api/chat/groups/[groupId]/settings` | ...ALL_CHAT_ROLES | write | agent.write |

### `circulars` — 11 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `circulars.create_circulars` | POST | `/api/circulars` | faculty, hod, staff, hostel_manager, vice_principal, principal, admin, sysadmin | write | agent.propose |
| `circulars.create_id_decide` | POST | `/api/circulars/[id]/decide` | vice_principal, principal, admin, sysadmin | write | agent.propose |
| `circulars.create_id_noted` | POST | `/api/circulars/[id]/noted` | student, faculty, hod, guardian, staff, operator, worker, admin, sysadmin | write | agent.propose |
| `circulars.create_id_relay` | POST | `/api/circulars/[id]/relay` | faculty, hod, staff, hostel_manager, admin, sysadmin | write | agent.propose |
| `circulars.create_id_remind` | POST | `/api/circulars/[id]/remind` | faculty, hod, hostel_manager, vice_principal, principal, admin, sysadmin | write | agent.propose |
| `circulars.create_ocr_classify` | POST | `/api/circulars/ocr-classify` | faculty, hod, hostel_manager, vice_principal, principal, admin, sysadmin | write | agent.propose |
| `circulars.get_circulars` | GET | `/api/circulars` | faculty, hod, staff, hostel_manager, vice_principal, principal, admin, sysadmin | read | agent.read |
| `circulars.get_id` | GET | `/api/circulars/[id]` | admin, sysadmin, principal, vice_principal | read | agent.read |
| `circulars.get_id_compliance` | GET | `/api/circulars/[id]/compliance` | faculty, hod, hostel_manager, vice_principal, principal, admin, sysadmin | sensitive_read | agent.read |
| `circulars.get_my_inbox` | GET | `/api/circulars/my-inbox` | faculty, hod, staff, student, guardian, operator, worker, admin, sysadmin | read | agent.read |
| `circulars.get_share_token` | GET | `/api/circulars/share/[token]` | student, faculty, hod, guardian, staff, operator, worker, vice_principal, principal, admin, sysadmin | sensitive_read | agent.read |

### `class` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `class.get_id_leaderboard` | GET | `/api/class/[id]/leaderboard` | student, faculty, hod, dean, principal, admin, sysadmin | read | agent.read |
| `class.get_id_leaderboard.csv` | GET | `/api/class/[id]/leaderboard.csv` | student, faculty, hod, dean, principal, admin, sysadmin | read | agent.read |

### `class-coordinators` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `class_coordinators.create_class_coordinators` | POST | `/api/class-coordinators` | authenticated | write | agent.propose |
| `class_coordinators.get_class_coordinators` | GET | `/api/class-coordinators` | admin+sysadmin *(default)* | read | agent.read |
| `class_coordinators.get_me` | GET | `/api/class-coordinators/me` | admin+sysadmin *(default)* | read | agent.read |

### `class-level-issues` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `class_level_issues.create_class_level_issues` | POST | `/api/class-level-issues` | authenticated | write | agent.propose |
| `class_level_issues.create_id_resolve` | POST | `/api/class-level-issues/[id]/resolve` | authenticated | write | agent.propose |
| `class_level_issues.get_class_level_issues` | GET | `/api/class-level-issues` | admin+sysadmin *(default)* | read | agent.read |

### `class-messages` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `class_messages.create_class_messages` | POST | `/api/class-messages` | authenticated | write | agent.propose |
| `class_messages.create_id_release` | POST | `/api/class-messages/[id]/release` | authenticated | write | agent.propose |
| `class_messages.get_class_messages` | GET | `/api/class-messages` | admin+sysadmin *(default)* | read | agent.read |

### `class-polls` — 7 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `class_polls.create_batch` | POST | `/api/class-polls/batch` | ...ALL_ROLES | write | agent.propose |
| `class_polls.create_class_polls` | POST | `/api/class-polls` | ...ALL_CHAT_ROLES | write | agent.propose |
| `class_polls.create_poll_d_close` | POST | `/api/class-polls/[pollId]/close` | ...ALL_ROLES | write | agent.propose |
| `class_polls.create_poll_d_vote` | POST | `/api/class-polls/[pollId]/vote` | ...ALL_ROLES | write | agent.propose |
| `class_polls.get_class_polls` | GET | `/api/class-polls` | ...ALL_CHAT_ROLES | read | agent.read |
| `class_polls.get_overview` | GET | `/api/class-polls/overview` | admin, sysadmin | read | agent.read |
| `class_polls.get_poll_d_csv` | GET | `/api/class-polls/[pollId]/csv` | ...ALL_ROLES | read | agent.read |

### `class-requests` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `class_requests.create_class_requests` | POST | `/api/class-requests` | authenticated | write | agent.propose |
| `class_requests.create_id_interest` | POST | `/api/class-requests/[id]/interest` | student | write | agent.propose |
| `class_requests.create_id_resolve` | POST | `/api/class-requests/[id]/resolve` | authenticated | write | agent.propose |
| `class_requests.create_id_schedule` | POST | `/api/class-requests/[id]/schedule` | faculty, hod, admin, sysadmin | write | agent.propose |
| `class_requests.get_class_requests` | GET | `/api/class-requests` | admin+sysadmin *(default)* | read | agent.read |
| `class_requests.get_id_metrics.csv` | GET | `/api/class-requests/[id]/metrics.csv` | student, faculty, hod, dean, admin, sysadmin | read | agent.read |

### `class-sessions` — 9 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `class_sessions.create_confirm_bulk` | POST | `/api/class-sessions/confirm-bulk` | authenticated | write | agent.propose |
| `class_sessions.create_reviews_review_d_reply` | POST | `/api/class-sessions/reviews/[reviewId]/reply` | authenticated | write | agent.propose |
| `class_sessions.create_session_d_confirm` | POST | `/api/class-sessions/[sessionId]/confirm` | authenticated | write | agent.propose |
| `class_sessions.create_session_d_review` | POST | `/api/class-sessions/[sessionId]/review` | authenticated | write | agent.propose |
| `class_sessions.get_confirmations_today` | GET | `/api/class-sessions/confirmations/today` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `class_sessions.get_live` | GET | `/api/class-sessions/live` | student, faculty, hod, vice_principal, principal, admin, sysadmin, supervisor | sensitive_read | agent.read |
| `class_sessions.get_reviews_review_d` | GET | `/api/class-sessions/reviews/[reviewId]` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `class_sessions.get_reviews_summary` | GET | `/api/class-sessions/reviews/summary` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `class_sessions.get_session_d` | GET | `/api/class-sessions/[sessionId]` | hod, dean, principal, vice_principal, supervisor, faculty, admin, sysadmin | sensitive_read | agent.read |

### `classes` — 9 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `classes.create_classes` | POST | `/api/classes` | hod, admin, sysadmin | write | agent.propose |
| `classes.create_generate` | POST | `/api/classes/generate` | hod, admin, sysadmin | write | agent.propose |
| `classes.create_id_attendance` | POST | `/api/classes/[id]/attendance` | admin+sysadmin *(default)* | write | agent.propose |
| `classes.delete_id` | DELETE | `/api/classes/[id]` | hod, admin | write | agent.write |
| `classes.get_classes` | GET | `/api/classes` | hod, admin, sysadmin | read | agent.read |
| `classes.get_id` | GET | `/api/classes/[id]` | hod, faculty, admin, sysadmin | read | agent.read |
| `classes.get_id_attendance` | GET | `/api/classes/[id]/attendance` | admin+sysadmin *(default)* | read | agent.read |
| `classes.get_id_students` | GET | `/api/classes/[id]/students` | hod, faculty, admin, sysadmin | read | agent.read |
| `classes.update_id` | PATCH | `/api/classes/[id]` | hod, admin | write | agent.write |

### `complaints` — 34 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `complaints.create_complaints` | POST | `/api/complaints` | authenticated | write | agent.propose |
| `complaints.create_id_attachments` | POST | `/api/complaints/[id]/attachments` | admin+sysadmin *(default)* | write | agent.propose |
| `complaints.create_id_call` | POST | `/api/complaints/[id]/call` | authenticated | write | agent.propose |
| `complaints.create_id_cosign` | POST | `/api/complaints/[id]/cosign` | admin+sysadmin *(default)* | write | agent.propose |
| `complaints.create_id_feedback` | POST | `/api/complaints/[id]/feedback` | admin+sysadmin *(default)* | write | agent.propose |
| `complaints.create_id_reopen` | POST | `/api/complaints/[id]/reopen` | admin+sysadmin *(default)* | write | agent.propose |
| `complaints.delete_id` | DELETE | `/api/complaints/[id]` | admin+sysadmin *(default)* | write | agent.write |
| `complaints.delete_id_attachments_att_d` | DELETE | `/api/complaints/[id]/attachments/[attId]` | admin+sysadmin *(default)* | write | agent.write |
| `complaints.get_analytics_domain_breakdown` | GET | `/api/complaints/analytics/domain-breakdown` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_analytics_satisfaction` | GET | `/api/complaints/analytics/satisfaction` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_analytics_sla_breaches` | GET | `/api/complaints/analytics/sla-breaches` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_analytics_summary` | GET | `/api/complaints/analytics/summary` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_audit_trail` | GET | `/api/complaints/audit/trail` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `complaints.get_categories` | GET | `/api/complaints/categories` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_complaints` | GET | `/api/complaints` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_config_features` | GET | `/api/complaints/config/features` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_config_notifications` | GET | `/api/complaints/config/notifications` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_config_permissions` | GET | `/api/complaints/config/permissions` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_config_priorities` | GET | `/api/complaints/config/priorities` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_config_routing` | GET | `/api/complaints/config/routing` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_config_sla` | GET | `/api/complaints/config/sla` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_config_version` | GET | `/api/complaints/config/version` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_export_advanced` | GET | `/api/complaints/export/advanced` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_id` | GET | `/api/complaints/[id]` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_id_attachments` | GET | `/api/complaints/[id]/attachments` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_id_attachments_att_d` | GET | `/api/complaints/[id]/attachments/[attId]` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_id_timeline` | GET | `/api/complaints/[id]/timeline` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_id_viewers` | GET | `/api/complaints/[id]/viewers` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_monthly_review` | GET | `/api/complaints/monthly-review` | admin, sysadmin, principal | read | agent.read |
| `complaints.get_notices` | GET | `/api/complaints/notices` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_search` | GET | `/api/complaints/search` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_tags` | GET | `/api/complaints/tags` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.get_watchlist` | GET | `/api/complaints/watchlist` | admin+sysadmin *(default)* | read | agent.read |
| `complaints.update_id` | PATCH | `/api/complaints/[id]` | admin+sysadmin *(default)* | write | agent.write |

### `conduct` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `conduct.create_flags_user_d_clear` | POST | `/api/conduct/flags/[userId]/clear` | admin, sysadmin | write | agent.propose |
| `conduct.create_flags_user_d_set` | POST | `/api/conduct/flags/[userId]/set` | admin, sysadmin | write | agent.propose |
| `conduct.get_flags_user_d` | GET | `/api/conduct/flags/[userId]` | student, guardian, parent, admin, sysadmin, principal, deputy_warden, hostel_manager | read | agent.read |

### `config` — 26 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `config.create_custom_reasons` | POST | `/api/config/custom-reasons` | sysadmin, admin, principal, hod, oie | write | agent.propose |
| `config.create_emergency_contacts` | POST | `/api/config/emergency-contacts` | authenticated | write | agent.propose |
| `config.create_exit_reasons` | POST | `/api/config/exit-reasons` | authenticated | write | agent.propose |
| `config.create_navigation` | POST | `/api/config/navigation` | sysadmin | write | agent.propose |
| `config.create_roles` | POST | `/api/config/roles` | sysadmin | write | agent.propose |
| `config.create_student_rules` | POST | `/api/config/student-rules` | admin, sysadmin | write | agent.propose |
| `config.delete_custom_reasons_id` | DELETE | `/api/config/custom-reasons/[id]` | sysadmin, admin, principal, hod, oie | write | agent.write |
| `config.delete_exit_reasons` | DELETE | `/api/config/exit-reasons` | authenticated | write | agent.write |
| `config.delete_navigation` | DELETE | `/api/config/navigation` | sysadmin | write | agent.write |
| `config.delete_roles` | DELETE | `/api/config/roles` | sysadmin | write | agent.write |
| `config.get_catalog` | GET | `/api/config/catalog` | authenticated | read | agent.read |
| `config.get_college_info` | GET | `/api/config/college-info` | **NONE** 🔴 | read | agent.read |
| `config.get_custom_reasons` | GET | `/api/config/custom-reasons` | **NONE** 🔴 | read | agent.read |
| `config.get_exit_reasons` | GET | `/api/config/exit-reasons` | **NONE** 🔴 | read | agent.read |
| `config.get_navigation` | GET | `/api/config/navigation` | **NONE** 🔴 | read | agent.read |
| `config.get_pass_types` | GET | `/api/config/pass-types` | student, parent, admin, sysadmin, faculty, principal | read | agent.read |
| `config.get_roles` | GET | `/api/config/roles` | **NONE** 🔴 | read | agent.read |
| `config.get_student_rules` | GET | `/api/config/student-rules` | **NONE** 🔴 | read | agent.read |
| `config.get_subjects` | GET | `/api/config/subjects` | faculty, hod, admin, student, sysadmin | read | agent.read |
| `config.replace_student_rules` | PUT | `/api/config/student-rules` | admin, sysadmin | write | agent.write |
| `config.update_college_info` | PATCH | `/api/config/college-info` | authenticated | write | agent.write |
| `config.update_custom_reasons_id` | PATCH | `/api/config/custom-reasons/[id]` | sysadmin, admin, principal, hod, oie | write | agent.write |
| `config.update_exit_reasons` | PATCH | `/api/config/exit-reasons` | authenticated | write | agent.write |
| `config.update_navigation` | PATCH | `/api/config/navigation` | sysadmin | write | agent.write |
| `config.update_pass_types` | PATCH | `/api/config/pass-types` | authenticated | write | agent.write |
| `config.update_roles` | PATCH | `/api/config/roles` | sysadmin | write | agent.write |

### `confirmations` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `confirmations.create_id_decide` | POST | `/api/confirmations/[id]/decide` | admin+sysadmin *(default)* | write | agent.propose |
| `confirmations.get_me` | GET | `/api/confirmations/me` | admin+sysadmin *(default)* | read | agent.read |

### `cron` — 32 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `cron.create_academic_automation` | POST | `/api/cron/academic-automation` | **NONE** 🔴 | write | agent.propose |
| `cron.create_alerts_eval` | POST | `/api/cron/alerts-eval` | **NONE** 🔴 | write | agent.propose |
| `cron.create_assignment_due_reminders` | POST | `/api/cron/assignment-due-reminders` | **NONE** 🔴 | write | agent.propose |
| `cron.create_audit_chain` | POST | `/api/cron/audit-chain` | **NONE** 🔴 | write | agent.propose |
| `cron.create_audit_rotate` | POST | `/api/cron/audit-rotate` | **NONE** 🔴 | write | agent.propose |
| `cron.create_birthday_check` | POST | `/api/cron/birthday-check` | **NONE** 🔴 | write | agent.propose |
| `cron.create_class_confirmation_prompts` | POST | `/api/cron/class-confirmation-prompts` | **NONE** 🔴 | write | agent.propose |
| `cron.create_class_issue_aggregation` | POST | `/api/cron/class-issue-aggregation` | **NONE** 🔴 | write | agent.propose |
| `cron.create_class_message_release` | POST | `/api/cron/class-message-release` | **NONE** 🔴 | write | agent.propose |
| `cron.create_class_reminders` | POST | `/api/cron/class-reminders` | **NONE** 🔴 | write | agent.propose |
| `cron.create_class_review_prompt` | POST | `/api/cron/class-review-prompt` | **NONE** 🔴 | write | agent.propose |
| `cron.create_complaint_sla_sweep` | POST | `/api/cron/complaint-sla-sweep` | **NONE** 🔴 | write | agent.propose |
| `cron.create_complaint_triage` | POST | `/api/cron/complaint-triage` | **NONE** 🔴 | write | agent.propose |
| `cron.create_dispatch_notifications` | POST | `/api/cron/dispatch-notifications` | **NONE** 🔴 | write | agent.propose |
| `cron.create_exam_eligibility_manifest` | POST | `/api/cron/exam-eligibility-manifest` | **NONE** 🔴 | write | agent.propose |
| `cron.create_expire_passes` | POST | `/api/cron/expire-passes` | **NONE** 🔴 | write | agent.propose |
| `cron.create_faculty_review` | POST | `/api/cron/faculty-review` | **NONE** 🔴 | write | agent.propose |
| `cron.create_gate_reconcile` | POST | `/api/cron/gate-reconcile` | **NONE** 🔴 | write | agent.propose |
| `cron.create_leave_chain` | POST | `/api/cron/leave-chain` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_event_tokens` | POST | `/api/cron/mess-event-tokens` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_finalize` | POST | `/api/cron/mess-finalize` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_no_show_check` | POST | `/api/cron/mess-no-show-check` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_reconcile` | POST | `/api/cron/mess-reconcile` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_reminder` | POST | `/api/cron/mess-reminder` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_review_digest` | POST | `/api/cron/mess-review-digest` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_review_retention` | POST | `/api/cron/mess-review-retention` | **NONE** 🔴 | write | agent.propose |
| `cron.create_mess_token_cleanup` | POST | `/api/cron/mess-token-cleanup` | **NONE** 🔴 | write | agent.propose |
| `cron.create_register_open` | POST | `/api/cron/register-open` | **NONE** 🔴 | write | agent.propose |
| `cron.create_sla_breach` | POST | `/api/cron/sla-breach` | **NONE** 🔴 | write | agent.propose |
| `cron.get_face_time_reconcile` | GET | `/api/cron/face-time-reconcile` | **NONE** 🔴 | read | agent.read |
| `cron.get_reports` | GET | `/api/cron/reports` | **NONE** 🔴 | read | agent.read |
| `cron.get_silence_ticker` | GET | `/api/cron/silence-ticker` | **NONE** 🔴 | read | agent.read |

### `dashboard` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `dashboard.get_campus` | GET | `/api/dashboard/campus` | admin, sysadmin, operator, supervisor, hod, hostel_manager, deputy_warden, mess_incharge | read | agent.read |
| `dashboard.get_hostel` | GET | `/api/dashboard/hostel` | admin, sysadmin, principal, vice_principal | read | agent.read |

### `delegations` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `delegations.get_graph` | GET | `/api/delegations/graph` | admin, sysadmin, principal, dean | read | agent.read |

### `departments` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `departments.create_departments` | POST | `/api/departments` | sysadmin, admin | write | agent.propose |
| `departments.delete_departments` | DELETE | `/api/departments` | sysadmin | write | agent.write |
| `departments.get_departments` | GET | `/api/departments` | admin+sysadmin *(default)* | read | agent.read |
| `departments.get_dept_classes` | GET | `/api/departments/[dept]/classes` | hod, admin, sysadmin | read | agent.read |
| `departments.update_departments` | PATCH | `/api/departments` | sysadmin, admin | write | agent.write |

### `deployment` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `deployment.get_logs` | GET | `/api/deployment/logs` | sysadmin | read | agent.read |

### `deputy-warden` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `deputy_warden.get_delegation` | GET | `/api/deputy-warden/delegation` | authenticated | read | agent.read |

### `dev` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `dev.create_contact` | POST | `/api/dev/contact` | **NONE** 🔴 | write | agent.propose |
| `dev.get_contact` | GET | `/api/dev/contact` | **NONE** 🔴 | read | agent.read |

### `devices` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `devices.create_devices` | POST | `/api/devices` | admin, sysadmin | write | agent.propose |
| `devices.get_devices` | GET | `/api/devices` | admin, sysadmin, operator, supervisor, hod, hostel_manager, deputy_warden | read | agent.read |

### `directory` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `directory.get_directory` | GET | `/api/directory` | admin+sysadmin *(default)* | read | agent.read |

### `disputes` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `disputes.create_disputes` | POST | `/api/disputes` | student, guardian, parent | write | agent.propose |
| `disputes.get_disputes` | GET | `/api/disputes` | student, guardian, parent, admin, sysadmin | read | agent.read |

### `docs` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `docs.get_docs` | GET | `/api/docs` | sysadmin | read | agent.read |

### `duty-schedule` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `duty_schedule.create_duty_schedule` | POST | `/api/duty-schedule` | READ_ROLES | write | agent.propose |
| `duty_schedule.get_duty_schedule` | GET | `/api/duty-schedule` | READ_ROLES | read | agent.read |

### `emergency` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `emergency.create_sos` | POST | `/api/emergency/sos` | authenticated | write | agent.propose |
| `emergency.get_alerts` | GET | `/api/emergency/alerts` | admin+sysadmin *(default)* | read | agent.read |
| `emergency.get_sos` | GET | `/api/emergency/sos` | admin+sysadmin *(default)* | read | agent.read |
| `emergency.update_alerts_id_acknowledge` | PATCH | `/api/emergency/alerts/[id]/acknowledge` | sysadmin, admin, supervisor, principal, operator, deputy_warden, hostel_manager | write | agent.write |
| `emergency.update_alerts_id_resolve` | PATCH | `/api/emergency/alerts/[id]/resolve` | sysadmin, admin, principal, supervisor | write | agent.write |

### `engagement` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `engagement.get_achievements_review` | GET | `/api/engagement/achievements/review` | student, parent, guardian, admin, sysadmin | read | agent.read |

### `exam` — 14 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `exam.create_access` | POST | `/api/exam/access` | exam_superintendent, exam_branch, oie, vice_principal, principal, admin, sysadmin | write | agent.propose |
| `exam.create_access_exceptions` | POST | `/api/exam/access-exceptions` | exam_superintendent, oie, exam_branch, admin, sysadmin, principal, vice_principal | write | agent.propose |
| `exam.create_eligibility_rules` | POST | `/api/exam/eligibility-rules` | controller_examinations, admin, sysadmin | write | agent.propose |
| `exam.create_hall_tickets_generate` | POST | `/api/exam/hall-tickets/generate` | addl_controller_automation, exam_branch, admin, sysadmin | write | agent.propose |
| `exam.create_results_process` | POST | `/api/exam/results/process` | addl_controller_results, admin, sysadmin | write | agent.propose |
| `exam.create_results_publish` | POST | `/api/exam/results/publish` | controller_examinations, admin, sysadmin | write | agent.propose |
| `exam.get_access` | GET | `/api/exam/access` | exam_superintendent, exam_branch, oie, vice_principal, principal, admin, sysadmin | read | agent.read |
| `exam.get_access_exceptions` | GET | `/api/exam/access-exceptions` | oie, exam_superintendent, exam_branch, admin, sysadmin, principal, vice_principal | read | agent.read |
| `exam.get_candidate_attendance` | GET | `/api/exam/candidate-attendance` | oie, admin, sysadmin, principal, vice_principal | read | agent.read |
| `exam.get_eligibility_rules` | GET | `/api/exam/eligibility-rules` | controller_examinations, oie, exam_branch, admin, sysadmin | read | agent.read |
| `exam.get_gap_detection` | GET | `/api/exam/gap-detection` | student, faculty, staff, hod, oie, admin, sysadmin, supervisor, exam_superintendent, vice_principal, principal | read | agent.read |
| `exam.get_hall_ticket_eligibility` | GET | `/api/exam/hall-ticket-eligibility` | student | read | agent.read |
| `exam.get_superintendent` | GET | `/api/exam/superintendent` | TIER.APPROVER | read | agent.read |
| `exam.update_access_exceptions` | PATCH | `/api/exam/access-exceptions` | exam_superintendent, oie, exam_branch, admin, sysadmin, principal, vice_principal | write | agent.write |

### `executive` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `executive.get_ai_inbox` | GET | `/api/executive/ai/inbox` | principal, vice_principal, admin, sysadmin | read | agent.read |

### `faculty` — 52 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `faculty.create_ai_attendance_execute` | POST | `/api/faculty/ai/attendance/execute` | faculty | write | agent.propose |
| `faculty.create_ai_attendance_prepare` | POST | `/api/faculty/ai/attendance/prepare` | faculty | write | agent.propose |
| `faculty.create_ai_confirm` | POST | `/api/faculty/ai/confirm` | faculty | write | agent.propose |
| `faculty.create_ai_evidence` | POST | `/api/faculty/ai/evidence` | faculty | write | agent.propose |
| `faculty.create_ai_intake` | POST | `/api/faculty/ai/intake` | faculty | write | agent.propose |
| `faculty.create_ai_marks_execute` | POST | `/api/faculty/ai/marks/execute` | faculty | write | agent.propose |
| `faculty.create_ai_marks_prepare` | POST | `/api/faculty/ai/marks/prepare` | faculty | write | agent.propose |
| `faculty.create_ai_mission` | POST | `/api/faculty/ai/mission` | faculty | write | agent.propose |
| `faculty.create_ai_mission_mission_d_correction` | POST | `/api/faculty/ai/mission/[missionId]/correction` | faculty | write | agent.propose |
| `faculty.create_assignments` | POST | `/api/faculty/assignments` | faculty | write | agent.propose |
| `faculty.create_assignments_id_deal_out` | POST | `/api/faculty/assignments/[id]/deal-out` | authenticated | write | agent.propose |
| `faculty.create_attendance_amend` | POST | `/api/faculty/attendance/amend` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.create_attendance_confirm` | POST | `/api/faculty/attendance/confirm` | faculty, hod, principal, vice_principal, admin, sysadmin | write | agent.propose |
| `faculty.create_attendance_import` | POST | `/api/faculty/attendance/import` | admin+sysadmin *(default)* | write | agent.propose |
| `faculty.create_attendance_lock` | POST | `/api/faculty/attendance/lock` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.create_attendance_take` | POST | `/api/faculty/attendance/take` | admin+sysadmin *(default)* | write | agent.propose |
| `faculty.create_bridge_reply` | POST | `/api/faculty/bridge/reply` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.create_class_id` | POST | `/api/faculty/class/[id]` | authenticated | write | agent.propose |
| `faculty.create_evaluations_save` | POST | `/api/faculty/evaluations/save` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.create_forms_submit` | POST | `/api/faculty/forms/submit` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.create_internal_exam_propose` | POST | `/api/faculty/internal-exam/propose` | faculty | write | agent.propose |
| `faculty.create_marks` | POST | `/api/faculty/marks` | faculty | write | agent.propose |
| `faculty.create_marks_correct` | POST | `/api/faculty/marks/correct` | addl_controller_academic, admin, sysadmin | write | agent.propose |
| `faculty.create_marks_import` | POST | `/api/faculty/marks/import` | faculty, hod | write | agent.propose |
| `faculty.create_marks_publish` | POST | `/api/faculty/marks/publish` | faculty, hod | write | agent.propose |
| `faculty.create_marks_submit` | POST | `/api/faculty/marks/submit` | faculty, hod | write | agent.propose |
| `faculty.create_materials` | POST | `/api/faculty/materials` | faculty | write | agent.propose |
| `faculty.create_mentees_act` | POST | `/api/faculty/mentees/act` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.create_registrations_advise` | POST | `/api/faculty/registrations/advise` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.create_study_materials` | POST | `/api/faculty/study-materials` | faculty, hod, admin, sysadmin | write | agent.propose |
| `faculty.get_ai_mission` | GET | `/api/faculty/ai/mission` | faculty | read | agent.read |
| `faculty.get_ai_mission_mission_d` | GET | `/api/faculty/ai/mission/[missionId]` | faculty | read | agent.read |
| `faculty.get_assignments` | GET | `/api/faculty/assignments` | faculty, student, hod, admin, sysadmin | read | agent.read |
| `faculty.get_attendance` | GET | `/api/faculty/attendance` | admin, sysadmin, hod, faculty, staff, principal | read | agent.read |
| `faculty.get_attendance_export` | GET | `/api/faculty/attendance/export` | faculty, hod, deputy_warden, oie, exam_superintendent, vice_principal, principal, admin, sysadmin, supervisor, dean | read | agent.read |
| `faculty.get_attendance_import_template` | GET | `/api/faculty/attendance/import/template` | admin+sysadmin *(default)* | read | agent.read |
| `faculty.get_attendance_roster` | GET | `/api/faculty/attendance/roster` | faculty, hod, admin, sysadmin | read | agent.read |
| `faculty.get_attendance_student_disputes` | GET | `/api/faculty/attendance/student-disputes` | operator, principal, admin, sysadmin | read | agent.read |
| `faculty.get_attendance_upcoming` | GET | `/api/faculty/attendance/upcoming` | faculty, staff, hod, principal, vice_principal, admin, sysadmin | read | agent.read |
| `faculty.get_class_id` | GET | `/api/faculty/class/[id]` | authenticated | read | agent.read |
| `faculty.get_faculty` | GET | `/api/faculty` | admin, sysadmin, hod, faculty, staff | read | agent.read |
| `faculty.get_internal_exam_propose` | GET | `/api/faculty/internal-exam/propose` | faculty, hod, admin, sysadmin | read | agent.read |
| `faculty.get_marks` | GET | `/api/faculty/marks` | faculty, hod, admin, sysadmin | read | agent.read |
| `faculty.get_materials` | GET | `/api/faculty/materials` | faculty, student, parent, guardian, hod, admin, sysadmin | read | agent.read |
| `faculty.get_mentees` | GET | `/api/faculty/mentees` | faculty, hod, admin, sysadmin | read | agent.read |
| `faculty.get_my_class_id` | GET | `/api/faculty/my-class/[id]` | faculty | read | agent.read |
| `faculty.get_my_classes` | GET | `/api/faculty/my-classes` | faculty | read | agent.read |
| `faculty.get_profile` | GET | `/api/faculty/profile` | faculty, admin, sysadmin | read | agent.read |
| `faculty.get_state` | GET | `/api/faculty/state` | faculty, hod, admin, sysadmin, principal | read | agent.read |
| `faculty.get_state_gatekeeper` | GET | `/api/faculty/state/gatekeeper` | faculty, hod, admin, sysadmin | read | agent.read |
| `faculty.get_study_materials` | GET | `/api/faculty/study-materials` | student, faculty, hod, dean, principal, admin, sysadmin | read | agent.read |
| `faculty.update_attendance_roster_student_d` | PATCH | `/api/faculty/attendance/roster/[studentId]` | admin+sysadmin *(default)* | write | agent.write |

### `faculty-assignments` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `faculty_assignments.create_faculty_assignments` | POST | `/api/faculty-assignments` | hod, admin, sysadmin | write | agent.propose |
| `faculty_assignments.delete_id` | DELETE | `/api/faculty-assignments/[id]` | hod, admin, sysadmin | write | agent.write |
| `faculty_assignments.get_faculty_assignments` | GET | `/api/faculty-assignments` | hod, faculty, admin, sysadmin | read | agent.read |

### `faculty-delegations` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `faculty_delegations.create_faculty_delegations` | POST | `/api/faculty-delegations` | authenticated | write | agent.propose |
| `faculty_delegations.get_faculty_delegations` | GET | `/api/faculty-delegations` | admin+sysadmin *(default)* | read | agent.read |

### `family` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `family.create_consent` | POST | `/api/family/consent` | authenticated | write | agent.propose |
| `family.create_harness` | POST | `/api/family/harness` | authenticated | write | agent.propose |
| `family.create_pay_dues` | POST | `/api/family/pay-dues` | authenticated | write | agent.propose |
| `family.create_visitor_request` | POST | `/api/family/visitor/request` | authenticated | write | agent.propose |
| `family.get_export_csv` | GET | `/api/family/export/csv` | admin+sysadmin *(default)* | read | agent.read |
| `family.get_state` | GET | `/api/family/state` | authenticated | read | agent.read |

### `features` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `features.get_features` | GET | `/api/features` | admin+sysadmin *(default)* | read | agent.read |

### `feedback` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `feedback.create_feedback` | POST | `/api/feedback` | authenticated | write | agent.propose |
| `feedback.get_feedback` | GET | `/api/feedback` | admin, sysadmin | read | agent.read |

### `forms` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `forms.create_submit` | POST | `/api/forms/submit` | student, admin, sysadmin | write | agent.propose |

### `gate` — 12 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `gate.create_device_push` | POST | `/api/gate/device-push` | **NONE** 🔴 | write | agent.propose |
| `gate.create_scan` | POST | `/api/gate/scan` | operator, principal, admin, sysadmin | write | agent.propose |
| `gate.create_scan_mess` | POST | `/api/gate/scan/mess` | operator, mess_incharge, admin, sysadmin | write | agent.propose |
| `gate.create_verify_face` | POST | `/api/gate/verify-face` | operator, admin, sysadmin | write | agent.propose |
| `gate.create_verify_pass` | POST | `/api/gate/verify-pass` | authenticated | write | agent.propose |
| `gate.create_verify_thumbprint` | POST | `/api/gate/verify-thumbprint` | operator, admin, sysadmin | write | agent.propose |
| `gate.get_devices` | GET | `/api/gate/devices` | admin, sysadmin | read | agent.read |
| `gate.get_logs` | GET | `/api/gate/logs` | admin, sysadmin, operator | read | agent.read |
| `gate.get_scan_id` | GET | `/api/gate/scan/[id]` | admin, sysadmin, supervisor, principal, vice_principal, dean, hod, guardian, parent, operator | read | agent.read |
| `gate.get_verify_leave_chain` | GET | `/api/gate/verify-leave-chain` | operator, supervisor, admin, sysadmin | read | agent.read |
| `gate.get_verify_pass` | GET | `/api/gate/verify-pass` | authenticated | read | agent.read |
| `gate.update_scan_id` | PATCH | `/api/gate/scan/[id]` | operator, supervisor, principal, admin, sysadmin | write | agent.write |

### `gates` — 11 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `gates.create_gates` | POST | `/api/gates` | admin, sysadmin | write | agent.propose |
| `gates.create_schedule` | POST | `/api/gates/schedule` | sysadmin, admin | write | agent.propose |
| `gates.delete_gates` | DELETE | `/api/gates` | sysadmin | write | agent.write |
| `gates.delete_id` | DELETE | `/api/gates/[id]` | admin, sysadmin | write | agent.write |
| `gates.delete_schedule_id` | DELETE | `/api/gates/schedule/[id]` | sysadmin, admin | write | agent.write |
| `gates.get_gates` | GET | `/api/gates` | admin, sysadmin, operator, supervisor, principal | read | agent.read |
| `gates.get_schedule` | GET | `/api/gates/schedule` | sysadmin, admin, operator | read | agent.read |
| `gates.get_schedule_current` | GET | `/api/gates/schedule/current` | admin+sysadmin *(default)* | read | agent.read |
| `gates.replace_schedule_id` | PUT | `/api/gates/schedule/[id]` | sysadmin, admin | write | agent.write |
| `gates.update_gates` | PATCH | `/api/gates` | admin, sysadmin | write | agent.write |
| `gates.update_id` | PATCH | `/api/gates/[id]` | admin, sysadmin | write | agent.write |

### `governance` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `governance.create_actions` | POST | `/api/governance/actions` | TIER.APPROVER | write | agent.propose |
| `governance.create_actions_id_execute` | POST | `/api/governance/actions/[id]/execute` | sysadmin | write | agent.propose |
| `governance.create_actions_id_sign` | POST | `/api/governance/actions/[id]/sign` | TIER.APPROVER | write | agent.propose |
| `governance.get_actions` | GET | `/api/governance/actions` | TIER.APP | read | agent.read |

### `guardian` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `guardian.create_links_reverify` | POST | `/api/guardian/links/reverify` | guardian, parent, admin, sysadmin | write | agent.propose |
| `guardian.create_verify` | POST | `/api/guardian/verify` | guardian, parent, admin, sysadmin | write | agent.propose |

### `harness` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `harness.create_harness` | POST | `/api/harness` | admin, sysadmin | write | agent.propose |

### `hierarchy` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `hierarchy.create_relationships` | POST | `/api/hierarchy/relationships` | authenticated | write | agent.propose |
| `hierarchy.delete_relationships_id` | DELETE | `/api/hierarchy/relationships/[id]` | authenticated | write | agent.write |
| `hierarchy.get_hierarchy` | GET | `/api/hierarchy` | admin+sysadmin *(default)* | read | agent.read |
| `hierarchy.update_relationships_id` | PATCH | `/api/hierarchy/relationships/[id]` | authenticated | write | agent.write |

### `hod` — 35 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `hod.create_attendance_corrections_id_resolve` | POST | `/api/hod/attendance/corrections/[id]/resolve` | hod, admin, sysadmin | write | agent.propose |
| `hod.create_class_id_set_cr` | POST | `/api/hod/class/[id]/set-cr` | hod, dean, admin, sysadmin | write | agent.propose |
| `hod.create_contents` | POST | `/api/hod/contents` | hod, faculty, admin, sysadmin | write | agent.propose |
| `hod.create_exam_review` | POST | `/api/hod/exam-review` | hod, controller_examinations, admin, sysadmin | write | agent.propose |
| `hod.create_os_approvals_1click` | POST | `/api/hod/os/approvals/1click` | hod, principal, admin, sysadmin | write | agent.propose |
| `hod.create_os_bridge_escalate_oie` | POST | `/api/hod/os/bridge/escalate-oie` | hod, principal, admin, sysadmin | write | agent.propose |
| `hod.create_os_bridge_reply` | POST | `/api/hod/os/bridge/reply` | hod, principal, admin, sysadmin | write | agent.propose |
| `hod.create_os_circular_recall` | POST | `/api/hod/os/circular/recall` | hod, principal, admin, sysadmin | write | agent.propose |
| `hod.create_os_courses_action` | POST | `/api/hod/os/courses/action` | hod, principal, admin, sysadmin | write | agent.propose |
| `hod.create_os_forms_submit` | POST | `/api/hod/os/forms/submit` | hod, principal, admin, sysadmin | write | agent.propose |
| `hod.create_preferences` | POST | `/api/hod/preferences` | authenticated | write | agent.propose |
| `hod.create_registrations_approve` | POST | `/api/hod/registrations/approve` | hod, principal, admin, sysadmin | write | agent.propose |
| `hod.create_schedule` | POST | `/api/hod/schedule` | hod, admin, sysadmin | write | agent.propose |
| `hod.get_attendance_corrections` | GET | `/api/hod/attendance/corrections` | hod, admin, sysadmin | read | agent.read |
| `hod.get_attendance_corrections_id` | GET | `/api/hod/attendance/corrections/[id]` | hod, admin, sysadmin | read | agent.read |
| `hod.get_attendance_performance` | GET | `/api/hod/attendance/performance` | hod, dean, principal, vice_principal, supervisor, admin, sysadmin | read | agent.read |
| `hod.get_attendance_sessions` | GET | `/api/hod/attendance-sessions` | hod, admin, sysadmin | sensitive_read | agent.read |
| `hod.get_classes` | GET | `/api/hod/classes` | hod, dean, principal, vice_principal, supervisor, admin, sysadmin | read | agent.read |
| `hod.get_classes_id_attendance` | GET | `/api/hod/classes/[id]/attendance` | hod, dean, principal, vice_principal, supervisor, admin, sysadmin | read | agent.read |
| `hod.get_contents` | GET | `/api/hod/contents` | hod, principal, vice_principal, admin, sysadmin | read | agent.read |
| `hod.get_dashboard` | GET | `/api/hod/dashboard` | hod, principal, admin, sysadmin | read | agent.read |
| `hod.get_departments` | GET | `/api/hod/departments` | hod, admin, sysadmin, principal | read | agent.read |
| `hod.get_exam_review` | GET | `/api/hod/exam-review` | hod, controller_examinations, admin, sysadmin | read | agent.read |
| `hod.get_faculty` | GET | `/api/hod/faculty` | admin, sysadmin, faculty, hod, staff | read | agent.read |
| `hod.get_faculty_id_classes` | GET | `/api/hod/faculty/[id]/classes` | hod, admin, sysadmin, principal, vice_principal | read | agent.read |
| `hod.get_leaves` | GET | `/api/hod/leaves` | hod, admin, sysadmin | read | agent.read |
| `hod.get_os_state` | GET | `/api/hod/os/state` | hod, principal, admin, sysadmin | read | agent.read |
| `hod.get_preferences` | GET | `/api/hod/preferences` | hod, admin, sysadmin | read | agent.read |
| `hod.get_preferences_channel` | GET | `/api/hod/preferences/channel` | hod, admin, sysadmin | read | agent.read |
| `hod.get_pulse` | GET | `/api/hod/pulse` | hod, faculty, principal, admin, sysadmin | read | agent.read |
| `hod.get_retention` | GET | `/api/hod/retention` | hod, principal, admin, sysadmin | sensitive_read | agent.read |
| `hod.get_schedule` | GET | `/api/hod/schedule` | hod, faculty, admin, sysadmin | read | agent.read |
| `hod.get_students_attendance` | GET | `/api/hod/students/attendance` | hod, dean, principal, vice_principal, supervisor, admin, sysadmin | read | agent.read |
| `hod.get_workforce` | GET | `/api/hod/workforce` | hod, admin, sysadmin, principal, vice_principal | read | agent.read |
| `hod.update_flexible_class_id` | PATCH | `/api/hod/flexible-class/[id]` | hod, principal, admin, sysadmin, vice_principal, dean | write | agent.write |

### `home` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `home.get_generate` | GET | `/api/home/generate` | **NONE** 🔴 | read | agent.read |
| `home.get_live` | GET | `/api/home/live` | **NONE** 🔴 | read | agent.read |

### `hostel` — 19 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `hostel.create_blocks_block_rooms_room_assign` | POST | `/api/hostel/blocks/[block]/rooms/[room]/assign` | authenticated | write | agent.propose |
| `hostel.create_bridge_reply_or_recall` | POST | `/api/hostel/bridge/reply-or-recall` | chief_warden, deputy_warden, hostel_manager, admin, sysadmin | write | agent.propose |
| `hostel.create_config_draft_and_lint` | POST | `/api/hostel/config/draft-and-lint` | chief_warden, deputy_warden, hostel_manager, admin, sysadmin | write | agent.propose |
| `hostel.create_hardware_reconcile` | POST | `/api/hostel/hardware/reconcile` | chief_warden, deputy_warden, hostel_manager, admin, sysadmin | write | agent.propose |
| `hostel.create_harness` | POST | `/api/hostel/harness` | chief_warden, deputy_warden, hostel_manager, admin, sysadmin | write | agent.propose |
| `hostel.create_housekeeping` | POST | `/api/hostel/housekeeping` | caretaker, deputy_warden, hostel_manager, admin, sysadmin | write | agent.propose |
| `hostel.create_mess_rebate_or_bill` | POST | `/api/hostel/mess/rebate-or-bill` | chief_warden, deputy_warden, hostel_manager, mess_incharge, admin, sysadmin | write | agent.propose |
| `hostel.create_passes_action` | POST | `/api/hostel/passes/action` | chief_warden, deputy_warden, hostel_manager, caretaker, admin, sysadmin | write | agent.propose |
| `hostel.create_room_allotments` | POST | `/api/hostel/room-allotments` | deputy_warden, hostel_manager, principal, admin, sysadmin | write | agent.propose |
| `hostel.get_blocks` | GET | `/api/hostel/blocks` | admin+sysadmin *(default)* | read | agent.read |
| `hostel.get_blocks_block_rooms` | GET | `/api/hostel/blocks/[block]/rooms` | admin+sysadmin *(default)* | read | agent.read |
| `hostel.get_blocks_block_students` | GET | `/api/hostel/blocks/[block]/students` | admin+sysadmin *(default)* | read | agent.read |
| `hostel.get_extended_absence_cross_ref` | GET | `/api/hostel/extended-absence-cross-ref` | student, faculty, staff, hod, oie, admin, sysadmin, supervisor, exam_superintendent, vice_principal, principal | read | agent.read |
| `hostel.get_housekeeping` | GET | `/api/hostel/housekeeping` | caretaker, deputy_warden, hostel_manager, principal, admin, sysadmin | read | agent.read |
| `hostel.get_occupancy_heatmap` | GET | `/api/hostel/occupancy-heatmap` | caretaker, deputy_warden, hostel_manager, principal, admin, sysadmin | read | agent.read |
| `hostel.get_returns_timeline` | GET | `/api/hostel/returns-timeline` | admin+sysadmin *(default)* | read | agent.read |
| `hostel.get_room_allotments` | GET | `/api/hostel/room-allotments` | caretaker, deputy_warden, hostel_manager, principal, admin, sysadmin | read | agent.read |
| `hostel.get_state` | GET | `/api/hostel/state` | chief_warden, deputy_warden, hostel_manager, principal, admin, sysadmin | read | agent.read |
| `hostel.get_tickets_sla` | GET | `/api/hostel/tickets/sla` | caretaker, deputy_warden, hostel_manager, worker, principal, admin, sysadmin | read | agent.read |

### `hostel-manager` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `hostel_manager.create_incidents` | POST | `/api/hostel-manager/incidents` | deputy_warden, hostel_manager, chief_warden, admin, sysadmin | write | agent.propose |
| `hostel_manager.create_incidents_id_escalate` | POST | `/api/hostel-manager/incidents/[id]/escalate` | chief_warden, principal, admin, sysadmin | write | agent.propose |
| `hostel_manager.create_rooms_allot` | POST | `/api/hostel-manager/rooms/allot` | hostel_manager, deputy_warden, chief_warden, admin, sysadmin | write | agent.propose |
| `hostel_manager.get_housekeeping_tasks` | GET | `/api/hostel-manager/housekeeping-tasks` | ...ROLES | read | agent.read |
| `hostel_manager.get_incidents` | GET | `/api/hostel-manager/incidents` | hostel_manager, deputy_warden, chief_warden, principal, admin, sysadmin | read | agent.read |
| `hostel_manager.get_summary` | GET | `/api/hostel-manager/summary` | ...ROLES | read | agent.read |

### `hostel-roster` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `hostel_roster.get_hostel_roster` | GET | `/api/hostel-roster` | READ_ROLES | read | agent.read |

### `hostel-structure` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `hostel_structure.create_hostel_structure` | POST | `/api/hostel-structure` | WRITE_ROLES | write | agent.propose |
| `hostel_structure.get_hostel_structure` | GET | `/api/hostel-structure` | READ_ROLES | read | agent.read |

### `hub` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `hub.get_student` | GET | `/api/hub/student` | student | read | agent.read |

### `integrations` — 11 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `integrations.create_id_sync` | POST | `/api/integrations/[id]/sync` | sysadmin, admin | write | agent.propose |
| `integrations.create_integrations` | POST | `/api/integrations` | sysadmin, admin | write | agent.propose |
| `integrations.create_lms_attendance` | POST | `/api/integrations/lms/attendance` | admin, sysadmin, operator | write | agent.propose |
| `integrations.create_lms_configure` | POST | `/api/integrations/lms/configure` | admin, sysadmin | write | agent.propose |
| `integrations.create_lms_sync` | POST | `/api/integrations/lms/sync` | admin, sysadmin | write | agent.propose |
| `integrations.create_test` | POST | `/api/integrations/test` | sysadmin, admin | write | agent.propose |
| `integrations.delete_id` | DELETE | `/api/integrations/[id]` | sysadmin, admin | write | agent.write |
| `integrations.get_integrations` | GET | `/api/integrations` | sysadmin, admin | read | agent.read |
| `integrations.get_logs` | GET | `/api/integrations/logs` | sysadmin, admin | read | agent.read |
| `integrations.replace_integrations` | PUT | `/api/integrations` | sysadmin, admin | write | agent.write |
| `integrations.update_id` | PATCH | `/api/integrations/[id]` | sysadmin, admin | write | agent.write |

### `intelligence` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `intelligence.create_command_center` | POST | `/api/intelligence/command-center` | sysadmin | write | agent.propose |
| `intelligence.get_command_center` | GET | `/api/intelligence/command-center` | admin, sysadmin | read | agent.read |

### `live-location` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `live_location.create_share_link` | POST | `/api/live-location/share-link` | admin, sysadmin, principal, vice_principal, dean, exam_superintendent, supervisor, hod, deputy_warden, hostel_manager, operator, faculty, staff, oie, emo, mess_incharge, caretaker, worker, student, guardian, parent | write | agent.propose |
| `live_location.create_telegram_push` | POST | `/api/live-location/telegram-push` | admin, sysadmin, principal, vice_principal, dean, exam_superintendent, supervisor, hod, deputy_warden, hostel_manager, operator, faculty, staff | write | agent.propose |
| `live_location.get_pings` | GET | `/api/live-location/pings` | admin, sysadmin, principal, vice_principal, dean, exam_superintendent, supervisor, hod, deputy_warden, hostel_manager, faculty, staff, oie, emo, mess_incharge, caretaker, worker, student, guardian, parent, visitor, operator | read | agent.read |
| `live_location.get_share` | GET | `/api/live-location/share` | **NONE** 🔴 | read | agent.read |

### `lockdown` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `lockdown.get_active` | GET | `/api/lockdown/active` | admin+sysadmin *(default)* | sensitive_read | agent.read |

### `mcp` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `mcp.create_mcp` | POST | `/api/mcp` | **NONE** 🔴 | write | agent.propose |
| `mcp.delete_mcp` | DELETE | `/api/mcp` | **NONE** 🔴 | write | agent.write |
| `mcp.get_mcp` | GET | `/api/mcp` | **NONE** 🔴 | read | agent.read |

### `me` — 11 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `me.create_consent` | POST | `/api/me/consent` | authenticated | write | agent.propose |
| `me.get_access_log` | GET | `/api/me/access-log` | authenticated | read | agent.read |
| `me.get_active_context` | GET | `/api/me/active-context` | authenticated | read | agent.read |
| `me.get_active_lockdown` | GET | `/api/me/active-lockdown` | authenticated | sensitive_read | agent.read |
| `me.get_consent` | GET | `/api/me/consent` | authenticated | read | agent.read |
| `me.get_passes` | GET | `/api/me/passes` | admin+sysadmin *(default)* | read | agent.read |
| `me.get_presence` | GET | `/api/me/presence` | student, admin, sysadmin | read | agent.read |
| `me.get_scope` | GET | `/api/me/scope` | student, staff, faculty, hod, dean, principal, admin, sysadmin | read | agent.read |
| `me.get_workspace` | GET | `/api/me/workspace` | authenticated | read | agent.read |
| `me.get_workspaces` | GET | `/api/me/workspaces` | authenticated | read | agent.read |
| `me.update_active_context` | PATCH | `/api/me/active-context` | authenticated | write | agent.write |

### `mess` — 81 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `mess.create_arrivals` | POST | `/api/mess/arrivals` | mess_incharge, principal, admin, sysadmin | write | agent.propose |
| `mess.create_days` | POST | `/api/mess/days` | authenticated | write | agent.propose |
| `mess.create_interest_polls` | POST | `/api/mess/interest-polls` | mess_incharge, admin, sysadmin | write | agent.propose |
| `mess.create_interest_polls_id_close` | POST | `/api/mess/interest-polls/[id]/close` | mess_incharge, admin, sysadmin | write | agent.propose |
| `mess.create_interest_polls_id_vote` | POST | `/api/mess/interest-polls/[id]/vote` | student, staff, admin, sysadmin | write | agent.propose |
| `mess.create_issues` | POST | `/api/mess/issues` | authenticated | write | agent.propose |
| `mess.create_menu_id_publish` | POST | `/api/mess/menu/[id]/publish` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_menu_id_signoff` | POST | `/api/mess/menu/[id]/signoff` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_menu_items` | POST | `/api/mess/menu-items` | authenticated | write | agent.propose |
| `mess.create_menu_items_id_interest` | POST | `/api/mess/menu-items/[id]/interest` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_menu_items_id_interest_poll` | POST | `/api/mess/menu-items/[id]/interest-poll` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_menus_id_items` | POST | `/api/mess/menus/[id]/items` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_operational_requests` | POST | `/api/mess/operational-requests` | authenticated | write | agent.propose |
| `mess.create_preference` | POST | `/api/mess/preference` | student, admin, sysadmin | write | agent.propose |
| `mess.create_reconcile` | POST | `/api/mess/reconcile` | mess_incharge, chief_warden, admin, sysadmin | write | agent.propose |
| `mess.create_reviews` | POST | `/api/mess/reviews` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_reviews_id_reply` | POST | `/api/mess/reviews/[id]/reply` | authenticated | write | agent.propose |
| `mess.create_revoke` | POST | `/api/mess/revoke` | authenticated | write | agent.propose |
| `mess.create_serve` | POST | `/api/mess/serve` | operator, mess_incharge, admin, sysadmin | write | agent.propose |
| `mess.create_special_events` | POST | `/api/mess/special-events` | authenticated | write | agent.propose |
| `mess.create_special_events_id_interests` | POST | `/api/mess/special-events/[id]/interests` | authenticated | write | agent.propose |
| `mess.create_special_events_id_token_revoke` | POST | `/api/mess/special-events/[id]/token/revoke` | authenticated | write | agent.propose |
| `mess.create_special_events_id_token_verify` | POST | `/api/mess/special-events/[id]/token/verify` | authenticated | write | agent.propose |
| `mess.create_special_items` | POST | `/api/mess/special-items` | mess_incharge, admin, sysadmin | write | agent.propose |
| `mess.create_special_items_id_close` | POST | `/api/mess/special-items/[id]/close` | mess_incharge, admin, sysadmin | write | agent.propose |
| `mess.create_token_bulk_revoke` | POST | `/api/mess/token/bulk-revoke` | authenticated | write | agent.propose |
| `mess.create_token_code_regenerate` | POST | `/api/mess/token/[code]/regenerate` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_token_code_revoke` | POST | `/api/mess/token/[code]/revoke` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_token_code_send_sms` | POST | `/api/mess/token/[code]/send-sms` | authenticated | write | agent.propose |
| `mess.create_tokens_redeem` | POST | `/api/mess/tokens/redeem` | admin+sysadmin *(default)* | write | agent.propose |
| `mess.create_violations` | POST | `/api/mess/violations` | mess_incharge, caretaker, deputy_warden, hostel_manager, admin, sysadmin | write | agent.propose |
| `mess.delete_days_id` | DELETE | `/api/mess/days/[id]` | authenticated | write | agent.write |
| `mess.delete_menu_items_id` | DELETE | `/api/mess/menu-items/[id]` | authenticated | write | agent.write |
| `mess.delete_reviews_id` | DELETE | `/api/mess/reviews/[id]` | admin+sysadmin *(default)* | write | agent.write |
| `mess.get_analytics` | GET | `/api/mess/analytics` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_arrivals` | GET | `/api/mess/arrivals` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_attendance` | GET | `/api/mess/attendance` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_bills` | GET | `/api/mess/bills` | mess_incharge, admin, sysadmin | read | agent.read |
| `mess.get_consumption` | GET | `/api/mess/consumption` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_days` | GET | `/api/mess/days` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_default` | GET | `/api/mess/default` | student | read | agent.read |
| `mess.get_history` | GET | `/api/mess/history` | student | read | agent.read |
| `mess.get_interest_polls` | GET | `/api/mess/interest-polls` | student, staff, mess_incharge, hostel_manager, admin, sysadmin | read | agent.read |
| `mess.get_interest_polls_id_result` | GET | `/api/mess/interest-polls/[id]/result` | mess_incharge, hostel_manager, admin, sysadmin | read | agent.read |
| `mess.get_inventory` | GET | `/api/mess/inventory` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_issues` | GET | `/api/mess/issues` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_live` | GET | `/api/mess/live` | mess_incharge, hostel_manager, caretaker, admin, sysadmin | read | agent.read |
| `mess.get_meal_counts` | GET | `/api/mess/meal-counts` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_meal_tokens_meal_ay_d` | GET | `/api/mess/meal-tokens/[mealDayId]` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `mess.get_menu` | GET | `/api/mess/menu` | student, admin, sysadmin, mess_incharge | read | agent.read |
| `mess.get_menu_catalog` | GET | `/api/mess/menu/catalog` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_menu_items` | GET | `/api/mess/menu-items` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_menu_items_id_interest_poll_results` | GET | `/api/mess/menu-items/[id]/interest-poll/results` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_menus` | GET | `/api/mess/menus` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_my_qr` | GET | `/api/mess/my-qr` | student, staff, admin, sysadmin | read | agent.read |
| `mess.get_my_token` | GET | `/api/mess/my-token` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `mess.get_operational_requests` | GET | `/api/mess/operational-requests` | mess_incharge, principal, admin, sysadmin | read | agent.read |
| `mess.get_preference` | GET | `/api/mess/preference` | student, admin, sysadmin | read | agent.read |
| `mess.get_reconcile` | GET | `/api/mess/reconcile` | mess_incharge, admin, sysadmin | read | agent.read |
| `mess.get_reviews` | GET | `/api/mess/reviews` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_reviews_aggregate` | GET | `/api/mess/reviews/aggregate` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_reviews_export` | GET | `/api/mess/reviews/export` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_reviews_summary` | GET | `/api/mess/reviews/summary` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_reviews_today` | GET | `/api/mess/reviews/today` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_reviews_trends` | GET | `/api/mess/reviews/trends` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_special_events` | GET | `/api/mess/special-events` | authenticated | read | agent.read |
| `mess.get_special_events_id_interests_counts` | GET | `/api/mess/special-events/[id]/interests/counts` | admin+sysadmin *(default)* | read | agent.read |
| `mess.get_special_events_id_token` | GET | `/api/mess/special-events/[id]/token` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `mess.get_special_events_id_token_audit` | GET | `/api/mess/special-events/[id]/token/audit` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `mess.get_special_items` | GET | `/api/mess/special-items` | mess_incharge, caretaker, hostel_manager, admin, sysadmin | read | agent.read |
| `mess.get_token_code` | GET | `/api/mess/token/[code]` | mess_incharge, principal, admin, sysadmin | sensitive_read | agent.read |
| `mess.get_token_verify` | GET | `/api/mess/token/verify` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `mess.get_tokens_anomaly` | GET | `/api/mess/tokens/anomaly` | mess_incharge, admin, sysadmin | sensitive_read | agent.read |
| `mess.get_tokens_block` | GET | `/api/mess/tokens/[block]` | mess_incharge, principal, admin, sysadmin | sensitive_read | agent.read |
| `mess.get_tokens_id` | GET | `/api/mess/tokens/id` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `mess.get_violations` | GET | `/api/mess/violations` | mess_incharge, caretaker, deputy_warden, hostel_manager, principal, admin, sysadmin | read | agent.read |
| `mess.replace_default` | PUT | `/api/mess/default` | student | write | agent.write |
| `mess.update_days_id` | PATCH | `/api/mess/days/[id]` | authenticated | write | agent.write |
| `mess.update_menu_items_id` | PATCH | `/api/mess/menu-items/[id]` | authenticated | write | agent.write |
| `mess.update_reviews_id` | PATCH | `/api/mess/reviews/[id]` | admin+sysadmin *(default)* | write | agent.write |
| `mess.update_special_events_id` | PATCH | `/api/mess/special-events/[id]` | authenticated | write | agent.write |

### `mobile` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `mobile.create_...path` | POST | `/api/mobile/[...path]` | **NONE** 🔴 | write | agent.propose |
| `mobile.get_...path` | GET | `/api/mobile/[...path]` | **NONE** 🔴 | read | agent.read |
| `mobile.get_history` | GET | `/api/mobile/history` | **NONE** 🔴 | read | agent.read |
| `mobile.get_idcard` | GET | `/api/mobile/idcard` | **NONE** 🔴 | read | agent.read |
| `mobile.get_profile` | GET | `/api/mobile/profile` | **NONE** 🔴 | read | agent.read |

### `movements` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `movements.get_csv` | GET | `/api/movements/csv` | admin+sysadmin *(default)* | read | agent.read |
| `movements.get_feed` | GET | `/api/movements/feed` | admin+sysadmin *(default)* | read | agent.read |
| `movements.get_movements` | GET | `/api/movements` | admin+sysadmin *(default)* | read | agent.read |

### `muster` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `muster.create_id_checkin` | POST | `/api/muster/[id]/checkin` | authenticated | write | agent.propose |
| `muster.create_id_close` | POST | `/api/muster/[id]/close` | authenticated | write | agent.propose |
| `muster.create_start` | POST | `/api/muster/start` | authenticated | write | agent.propose |
| `muster.get_active` | GET | `/api/muster/active` | admin+sysadmin *(default)* | read | agent.read |

### `my` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `my.get_pass_notifications` | GET | `/api/my/pass-notifications` | admin+sysadmin *(default)* | read | agent.read |

### `notifications` — 7 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `notifications.create_preferences` | POST | `/api/notifications/preferences` | authenticated | write | agent.propose |
| `notifications.create_read_all` | POST | `/api/notifications/read-all` | authenticated | write | agent.propose |
| `notifications.delete_id` | DELETE | `/api/notifications/[id]` | authenticated | write | agent.write |
| `notifications.get_notifications` | GET | `/api/notifications` | authenticated | read | agent.read |
| `notifications.get_preferences` | GET | `/api/notifications/preferences` | authenticated | read | agent.read |
| `notifications.replace_preferences` | PUT | `/api/notifications/preferences` | authenticated | write | agent.write |
| `notifications.update_id` | PATCH | `/api/notifications/[id]` | authenticated | write | agent.write |

### `occupancy` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `occupancy.get_current` | GET | `/api/occupancy/current` | admin, sysadmin, operator | read | agent.read |
| `occupancy.get_history` | GET | `/api/occupancy/history` | admin, sysadmin | read | agent.read |
| `occupancy.get_presence_matrix` | GET | `/api/occupancy/presence-matrix` | admin, sysadmin, operator, supervisor, principal, vice_principal, caretaker, deputy_warden, hostel_manager, exam_branch, oie, exam_superintendent, faculty, staff, worker, visitor | read | agent.read |

### `oie` — 7 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `oie.create_bridge_reply_or_recall` | POST | `/api/oie/bridge/reply-or-recall` | oie, exam_branch, exam_superintendent, admin, sysadmin | write | agent.propose |
| `oie.create_harness` | POST | `/api/oie/harness` | oie, exam_superintendent, admin, sysadmin | write | agent.propose |
| `oie.create_rcrv_process` | POST | `/api/oie/rcrv/process` | oie, exam_branch, exam_superintendent, admin, sysadmin | write | agent.propose |
| `oie.create_regulations_draft_and_lint` | POST | `/api/oie/regulations/draft-and-lint` | oie, exam_branch, exam_superintendent, admin, sysadmin | write | agent.propose |
| `oie.create_results_publish_or_hold` | POST | `/api/oie/results/publish-or-hold` | oie, exam_branch, exam_superintendent, admin, sysadmin | write | agent.propose |
| `oie.get_queue` | GET | `/api/oie/queue` | ...VIEW_ROLES | read | agent.read |
| `oie.get_state` | GET | `/api/oie/state` | oie, exam_branch, exam_superintendent, principal, admin, sysadmin | read | agent.read |

### `omniroute` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `omniroute.get_usage` | GET | `/api/omniroute/usage` | TIER.APP | read | agent.read |

### `onboarding` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `onboarding.create_complete` | POST | `/api/onboarding/complete` | authenticated | write | agent.propose |
| `onboarding.get_next` | GET | `/api/onboarding/next` | admin+sysadmin *(default)* | read | agent.read |

### `operator` — 26 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `operator.create_advanced` | POST | `/api/operator/advanced` | operator, principal, admin, sysadmin | write | agent.propose |
| `operator.create_claim_gate` | POST | `/api/operator/claim-gate` | operator, supervisor, sysadmin | write | agent.propose |
| `operator.create_emergency_dispatch` | POST | `/api/operator/emergency-dispatch` | operator, supervisor, admin, sysadmin | write | agent.propose |
| `operator.create_entry_type` | POST | `/api/operator/entry-type` | operator, supervisor, admin, sysadmin | write | agent.propose |
| `operator.create_gate_device_health` | POST | `/api/operator/gate/device-health` | operator, supervisor, admin, sysadmin | write | agent.propose |
| `operator.create_kiosk_session` | POST | `/api/operator/kiosk-session` | **NONE** 🔴 | write | agent.propose |
| `operator.create_location` | POST | `/api/operator/location` | operator | write | agent.propose |
| `operator.create_manual_entry` | POST | `/api/operator/manual-entry` | operator, principal, admin, sysadmin | write | agent.propose |
| `operator.create_mode` | POST | `/api/operator/mode` | admin, sysadmin, supervisor | write | agent.propose |
| `operator.create_passes_batch_verify` | POST | `/api/operator/passes/batch-verify` | operator, supervisor, admin, sysadmin | write | agent.propose |
| `operator.create_register_thumbprint` | POST | `/api/operator/register-thumbprint` | admin, sysadmin, operator | write | agent.propose |
| `operator.get_advanced` | GET | `/api/operator/advanced` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_kiosk_session` | GET | `/api/operator/kiosk-session` | **NONE** 🔴 | sensitive_read | agent.read |
| `operator.get_last_scan` | GET | `/api/operator/last-scan` | operator, supervisor, admin, sysadmin | read | agent.read |
| `operator.get_lookup` | GET | `/api/operator/lookup` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_manual_entry` | GET | `/api/operator/manual-entry` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_mode` | GET | `/api/operator/mode` | undefined | read | agent.read |
| `operator.get_my_schedule` | GET | `/api/operator/my-schedule` | operator, worker | read | agent.read |
| `operator.get_recent_scans_summary` | GET | `/api/operator/recent-scans/summary` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_scans_id_edits` | GET | `/api/operator/scans/[id]/edits` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_security_presence` | GET | `/api/operator/security-presence` | operator, supervisor, admin, sysadmin | sensitive_read | agent.read |
| `operator.get_stats` | GET | `/api/operator/stats` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_stats_exit_reasons` | GET | `/api/operator/stats/exit-reasons` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_stats_weekly` | GET | `/api/operator/stats/weekly` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.get_transactions` | GET | `/api/operator/transactions` | operator, principal, admin, sysadmin | read | agent.read |
| `operator.update_scans_id_category` | PATCH | `/api/operator/scans/[id]/category` | operator, principal, admin, sysadmin | write | agent.write |

### `ops` — 8 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `ops.create_caretaker_night_roll` | POST | `/api/ops/caretaker/night-roll` | caretaker, hostel_manager, admin, sysadmin | write | agent.propose |
| `ops.create_caretaker_ticket` | POST | `/api/ops/caretaker/ticket` | authenticated | write | agent.propose |
| `ops.create_harness` | POST | `/api/ops/harness` | mess_incharge, caretaker, supervisor, worker | write | agent.propose |
| `ops.create_mess_lock_daily_rate` | POST | `/api/ops/mess/lock-daily-rate` | authenticated | write | agent.propose |
| `ops.create_supervisor_dispatch` | POST | `/api/ops/supervisor/dispatch` | authenticated | write | agent.propose |
| `ops.create_supervisor_verify` | POST | `/api/ops/supervisor/verify` | authenticated | write | agent.propose |
| `ops.create_worker_task_action` | POST | `/api/ops/worker/task-action` | authenticated | write | agent.propose |
| `ops.get_state` | GET | `/api/ops/state` | authenticated | read | agent.read |

### `org-map` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `org_map.get_org_map` | GET | `/api/org-map` | ORG_MAP_ROLES | read | agent.read |

### `parent` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `parent.create_leave_acknowledge` | POST | `/api/parent/leave/acknowledge` | parent, guardian, admin, sysadmin | write | agent.propose |
| `parent.get_child_activity` | GET | `/api/parent/child-activity` | parent, guardian, admin, sysadmin | read | agent.read |
| `parent.get_now` | GET | `/api/parent/now` | parent, guardian, admin, sysadmin | read | agent.read |
| `parent.get_weekly_digest` | GET | `/api/parent/weekly-digest` | parent, guardian | read | agent.read |

### `parents` — 8 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `parents.create_link` | POST | `/api/parents/link` | admin, sysadmin | write | agent.propose |
| `parents.create_me_consent` | POST | `/api/parents/me/consent` | admin+sysadmin *(default)* | write | agent.propose |
| `parents.create_parents` | POST | `/api/parents` | admin, sysadmin | write | agent.propose |
| `parents.get_me` | GET | `/api/parents/me` | ...ROLES | read | agent.read |
| `parents.get_me_children` | GET | `/api/parents/me/children` | admin+sysadmin *(default)* | read | agent.read |
| `parents.get_me_children_child_d_movements` | GET | `/api/parents/me/children/[childId]/movements` | admin+sysadmin *(default)* | read | agent.read |
| `parents.get_me_children_child_d_passes` | GET | `/api/parents/me/children/[childId]/passes` | admin+sysadmin *(default)* | read | agent.read |
| `parents.get_parents` | GET | `/api/parents` | admin, sysadmin | read | agent.read |

### `passes` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `passes.create_pass_d_action` | POST | `/api/passes/[passId]/action` | admin, sysadmin, operator, supervisor, principal, caretaker | write | agent.propose |
| `passes.create_pass_d_feedback` | POST | `/api/passes/[passId]/feedback` | student, guardian, parent, admin, sysadmin | write | agent.propose |
| `passes.create_passes` | POST | `/api/passes` | student, parent, guardian, admin, sysadmin, operator | write | agent.propose |
| `passes.get_pass_d` | GET | `/api/passes/[passId]` | admin, sysadmin, parent, guardian, visitor, student, principal, caretaker, deputy_warden, hostel_manager, chief_warden | read | agent.read |
| `passes.get_passes` | GET | `/api/passes` | admin, sysadmin, operator, parent, guardian, student, supervisor, principal, visitor, caretaker, deputy_warden, hostel_manager, chief_warden | read | agent.read |
| `passes.replace_pass_d` | PUT | `/api/passes/[passId]` | admin, sysadmin, principal | write | agent.write |

### `permissions` — 27 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `permissions.create_bulk` | POST | `/api/permissions/bulk` | caretaker, deputy_warden, hostel_manager, principal, vice_principal, hod, faculty, oie, operator, admin, sysadmin | write | agent.propose |
| `permissions.create_direct_generate` | POST | `/api/permissions/direct-generate` | authenticated | write | agent.propose |
| `permissions.create_permissions` | POST | `/api/permissions` | authenticated | write | agent.propose |
| `permissions.create_preview` | POST | `/api/permissions/preview` | authenticated | write | agent.propose |
| `permissions.create_ticket_amend` | POST | `/api/permissions/[ticket]/amend` | authenticated | write | agent.propose |
| `permissions.create_ticket_biometric` | POST | `/api/permissions/[ticket]/biometric` | authenticated | write | agent.propose |
| `permissions.create_ticket_comments` | POST | `/api/permissions/[ticket]/comments` | admin+sysadmin *(default)* | write | agent.propose |
| `permissions.create_ticket_escalate` | POST | `/api/permissions/[ticket]/escalate` | admin+sysadmin *(default)* | write | agent.propose |
| `permissions.create_ticket_forward` | POST | `/api/permissions/[ticket]/forward` | authenticated | write | agent.propose |
| `permissions.create_ticket_forward_bundle` | POST | `/api/permissions/[ticket]/forward-bundle` | principal, vice_principal, admin, sysadmin | write | agent.propose |
| `permissions.create_ticket_revoke` | POST | `/api/permissions/[ticket]/revoke` | admin+sysadmin *(default)* | write | agent.propose |
| `permissions.create_ticket_sign` | POST | `/api/permissions/[ticket]/sign` | authenticated | write | agent.propose |
| `permissions.create_ticket_upload` | POST | `/api/permissions/[ticket]/upload` | authenticated | write | agent.propose |
| `permissions.get_active` | GET | `/api/permissions/active` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.get_approved` | GET | `/api/permissions/approved` | authenticated | read | agent.read |
| `permissions.get_export` | GET | `/api/permissions/export` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.get_my_counts` | GET | `/api/permissions/my-counts` | authenticated | read | agent.read |
| `permissions.get_permissions` | GET | `/api/permissions` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.get_ticket` | GET | `/api/permissions/[ticket]` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.get_ticket_can_act` | GET | `/api/permissions/[ticket]/can-act` | admin, principal, deputy_warden, hostel_manager, caretaker, faculty, hod, vice_principal, exam_branch, sysadmin, oie, mess_incharge | read | agent.read |
| `permissions.get_ticket_comments` | GET | `/api/permissions/[ticket]/comments` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.get_ticket_document` | GET | `/api/permissions/[ticket]/document` | authenticated | read | agent.read |
| `permissions.get_ticket_document_verify` | GET | `/api/permissions/[ticket]/document/verify` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.get_ticket_qr` | GET | `/api/permissions/[ticket]/qr` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.get_ticket_track` | GET | `/api/permissions/[ticket]/track` | student, guardian, parent, admin, sysadmin | read | agent.read |
| `permissions.get_ticket_verify` | GET | `/api/permissions/[ticket]/verify` | admin+sysadmin *(default)* | read | agent.read |
| `permissions.update_ticket` | PATCH | `/api/permissions/[ticket]` | authenticated | write | agent.write |

### `persons` — 7 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `persons.create_persons` | POST | `/api/persons` | admin, sysadmin | write | agent.propose |
| `persons.delete_persons` | DELETE | `/api/persons` | admin, sysadmin | write | agent.write |
| `persons.get_persons` | GET | `/api/persons` | operator, admin, sysadmin, parent, guardian, faculty, staff, principal, vice_principal | read | agent.read |
| `persons.get_unique_d` | GET | `/api/persons/[uniqueId]` | admin, sysadmin, student, parent, guardian, faculty, staff, operator, worker | read | agent.read |
| `persons.get_unique_d_history` | GET | `/api/persons/[uniqueId]/history` | admin, sysadmin, operator, student, faculty, staff, worker, parent, guardian, principal, supervisor | read | agent.read |
| `persons.get_unique_d_history_csv` | GET | `/api/persons/[uniqueId]/history/csv` | admin+sysadmin *(default)* | read | agent.read |
| `persons.update_persons` | PATCH | `/api/persons` | admin, sysadmin | write | agent.write |

### `policy` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `policy.get_verification_runs` | GET | `/api/policy/verification-runs` | TIER.APP | read | agent.read |

### `positions` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `positions.create_id_occupants` | POST | `/api/positions/[id]/occupants` | authenticated | write | agent.propose |
| `positions.get_id` | GET | `/api/positions/[id]` | admin+sysadmin *(default)* | read | agent.read |
| `positions.get_positions` | GET | `/api/positions` | admin+sysadmin *(default)* | read | agent.read |

### `preferences` — 4 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `preferences.get_preferences` | GET | `/api/preferences` | **NONE** 🔴 | read | agent.read |
| `preferences.get_theme` | GET | `/api/preferences/theme` | **NONE** 🔴 | read | agent.read |
| `preferences.update_preferences` | PATCH | `/api/preferences` | **NONE** 🔴 | write | agent.write |
| `preferences.update_theme` | PATCH | `/api/preferences/theme` | **NONE** 🔴 | write | agent.write |

### `presence` — 6 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `presence.create_uncategorized_person_d_categorize` | POST | `/api/presence/uncategorized/[personId]/categorize` | authenticated | write | agent.propose |
| `presence.get_list` | GET | `/api/presence/list` | admin+sysadmin *(default)* | read | agent.read |
| `presence.get_matrix` | GET | `/api/presence/matrix` | admin+sysadmin *(default)* | read | agent.read |
| `presence.get_person_id_timeline` | GET | `/api/presence/person/[id]/timeline` | admin+sysadmin *(default)* | read | agent.read |
| `presence.get_taxonomy_tree` | GET | `/api/presence/taxonomy-tree` | admin+sysadmin *(default)* | read | agent.read |
| `presence.get_uncategorized` | GET | `/api/presence/uncategorized` | admin+sysadmin *(default)* | read | agent.read |

### `principal` — 43 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `principal.create_attention` | POST | `/api/principal/attention` | WRITE_ROLES | write | agent.propose |
| `principal.create_contents` | POST | `/api/principal/contents` | principal, admin, sysadmin | write | agent.propose |
| `principal.create_contents_upload` | POST | `/api/principal/contents/upload` | principal, admin, sysadmin, vice_principal, hod | write | agent.propose |
| `principal.create_delegations` | POST | `/api/principal/delegations` | principal, admin, sysadmin | write | agent.propose |
| `principal.create_escalations_id_resolve` | POST | `/api/principal/escalations/[id]/resolve` | WRITE_ROLES | write | agent.propose |
| `principal.create_harness` | POST | `/api/principal/harness` | principal, sysadmin, admin, vice_principal | write | agent.propose |
| `principal.create_inbound_flag_d_respond` | POST | `/api/principal/inbound/[flagId]/respond` | principal, admin, sysadmin | write | agent.propose |
| `principal.create_policy_lint_and_dryrun` | POST | `/api/principal/policy/lint-and-dryrun` | principal, admin, sysadmin | write | agent.propose |
| `principal.create_policy_publish_or_rollback` | POST | `/api/principal/policy/publish-or-rollback` | principal, admin, sysadmin, vice_principal | write | agent.propose |
| `principal.create_quorum_sign` | POST | `/api/principal/quorum/sign` | principal, admin, sysadmin | write | agent.propose |
| `principal.create_rollover_execute` | POST | `/api/principal/rollover/execute` | principal, admin | write | agent.propose |
| `principal.get_attention` | GET | `/api/principal/attention` | READ_ROLES | read | agent.read |
| `principal.get_audit` | GET | `/api/principal/audit` | READ_ROLES | sensitive_read | agent.read |
| `principal.get_audit_id` | GET | `/api/principal/audit/[id]` | READ_ROLES | sensitive_read | agent.read |
| `principal.get_catch_up` | GET | `/api/principal/catch-up` | principal, admin, sysadmin | read | agent.read |
| `principal.get_class_attendance` | GET | `/api/principal/class-attendance` | principal, admin, sysadmin, hod | read | agent.read |
| `principal.get_contents` | GET | `/api/principal/contents` | principal, vice_principal, admin, sysadmin | read | agent.read |
| `principal.get_dashboard` | GET | `/api/principal/dashboard` | principal, vice_principal, admin, sysadmin | read | agent.read |
| `principal.get_decisions` | GET | `/api/principal/decisions` | READ_ROLES | read | agent.read |
| `principal.get_decisions_id` | GET | `/api/principal/decisions/[id]` | READ_ROLES | read | agent.read |
| `principal.get_delegations` | GET | `/api/principal/delegations` | principal, admin, sysadmin | read | agent.read |
| `principal.get_delegations_id` | GET | `/api/principal/delegations/[id]` | READ_ROLES | read | agent.read |
| `principal.get_digest` | GET | `/api/principal/digest` | principal, vice_principal, admin, sysadmin | read | agent.read |
| `principal.get_emergency` | GET | `/api/principal/emergency` | READ_ROLES | read | agent.read |
| `principal.get_emergency_id` | GET | `/api/principal/emergency/[id]` | READ_ROLES | read | agent.read |
| `principal.get_escalations` | GET | `/api/principal/escalations` | READ_ROLES | read | agent.read |
| `principal.get_escalations_id` | GET | `/api/principal/escalations/[id]` | READ_ROLES | read | agent.read |
| `principal.get_governance_analytics` | GET | `/api/principal/governance/analytics` | READ_ROLES | read | agent.read |
| `principal.get_governance_case_documents` | GET | `/api/principal/governance/case-documents` | READ_ROLES | read | agent.read |
| `principal.get_inbound` | GET | `/api/principal/inbound` | principal, admin, sysadmin | read | agent.read |
| `principal.get_inbox_review` | GET | `/api/principal/inbox/review` | principal, admin, sysadmin | read | agent.read |
| `principal.get_operations` | GET | `/api/principal/operations` | principal, admin, sysadmin | read | agent.read |
| `principal.get_retention` | GET | `/api/principal/retention` | principal, vice_principal, admin, sysadmin | sensitive_read | agent.read |
| `principal.get_role_activity` | GET | `/api/principal/role-activity` | principal, vice_principal, admin, sysadmin | read | agent.read |
| `principal.get_role_context` | GET | `/api/principal/role-context` | principal, admin, sysadmin | read | agent.read |
| `principal.get_sla_heatmap` | GET | `/api/principal/sla-heatmap` | principal, admin, sysadmin | read | agent.read |
| `principal.get_staff_id` | GET | `/api/principal/staff/[id]` | principal, vice_principal, admin, sysadmin, hod, dean, supervisor | read | agent.read |
| `principal.get_state` | GET | `/api/principal/state` | principal, admin, sysadmin, vice_principal | read | agent.read |
| `principal.get_student_overview` | GET | `/api/principal/student-overview` | principal, vice_principal, admin, sysadmin | read | agent.read |
| `principal.get_student_overview_matrix` | GET | `/api/principal/student-overview/matrix` | principal, vice_principal, admin, sysadmin | read | agent.read |
| `principal.get_students_id` | GET | `/api/principal/students/[id]` | principal, vice_principal, admin, sysadmin, hod, dean, supervisor | read | agent.read |
| `principal.get_students_id_requests` | GET | `/api/principal/students/[id]/requests` | principal, vice_principal, admin, sysadmin | read | agent.read |
| `principal.get_week_digest` | GET | `/api/principal/week-digest` | principal, admin, sysadmin | read | agent.read |

### `profile` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `profile.get_profile` | GET | `/api/profile` | admin+sysadmin *(default)* | read | agent.read |
| `profile.update_profile` | PATCH | `/api/profile` | admin+sysadmin *(default)* | write | agent.write |

### `profiles` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `profiles.get_user_d` | GET | `/api/profiles/[userId]` | admin+sysadmin *(default)* | read | agent.read |

### `qr` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `qr.create_verify` | POST | `/api/qr/verify` | faculty, operator, staff, hod, admin, sysadmin | write | agent.propose |
| `qr.get_me_identity` | GET | `/api/qr/me/identity` | student, admin, sysadmin | read | agent.read |
| `qr.get_me_rotating` | GET | `/api/qr/me/rotating` | student, admin, sysadmin | read | agent.read |

### `question-pool` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `question_pool.create_question_pool` | POST | `/api/question-pool` | authenticated | write | agent.propose |
| `question_pool.get_question_pool` | GET | `/api/question-pool` | authenticated | read | agent.read |

### `reconciliation` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `reconciliation.create_anomalies_id_action` | POST | `/api/reconciliation/anomalies/[id]/action` | authenticated | write | agent.propose |
| `reconciliation.get_anomalies` | GET | `/api/reconciliation/anomalies` | admin+sysadmin *(default)* | read | agent.read |

### `records` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `records.get_me` | GET | `/api/records/me` | student, guardian, parent, admin, sysadmin | read | agent.read |

### `ref` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `ref.get_categories` | GET | `/api/ref/categories` | operator, supervisor, deputy_warden, exam_superintendent, oie, admin, sysadmin | read | agent.read |

### `registrations` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `registrations.create_id_decision` | POST | `/api/registrations/[id]/decision` | sysadmin, admin, hod, faculty, principal | write | agent.propose |
| `registrations.create_submit` | POST | `/api/registrations/submit` | student, sysadmin, admin | write | agent.propose |
| `registrations.get_options` | GET | `/api/registrations/options` | sysadmin, admin, hod, student, faculty, principal | read | agent.read |

### `regulations` — 3 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `regulations.create_publish` | POST | `/api/regulations/publish` | principal | write | agent.propose |
| `regulations.create_publish_dry_run` | POST | `/api/regulations/publish/dry-run` | principal, admin, oie | write | agent.propose |
| `regulations.get_publish_dry_run` | GET | `/api/regulations/publish/dry-run` | principal, admin, oie | read | agent.read |

### `resources` — 18 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `resources.create_categories` | POST | `/api/resources/categories` | admin, sysadmin | write | agent.propose |
| `resources.create_curriculum` | POST | `/api/resources/curriculum` | faculty, hod, admin, sysadmin | write | agent.propose |
| `resources.create_items` | POST | `/api/resources/items` | faculty, hod, admin, sysadmin, student | write | agent.propose |
| `resources.create_permissions` | POST | `/api/resources/permissions` | admin, sysadmin, hod | write | agent.propose |
| `resources.create_spaces` | POST | `/api/resources/spaces` | admin, sysadmin, hod | write | agent.propose |
| `resources.delete_categories` | DELETE | `/api/resources/categories` | admin, sysadmin | write | agent.write |
| `resources.delete_curriculum` | DELETE | `/api/resources/curriculum` | faculty, hod, admin, sysadmin | write | agent.write |
| `resources.delete_items` | DELETE | `/api/resources/items` | faculty, hod, admin, sysadmin, student | write | agent.write |
| `resources.get_categories` | GET | `/api/resources/categories` | faculty, hod, admin, sysadmin, student | read | agent.read |
| `resources.get_curriculum` | GET | `/api/resources/curriculum` | faculty, hod, admin, sysadmin, student | read | agent.read |
| `resources.get_download` | GET | `/api/resources/download` | faculty, hod, admin, sysadmin, student | read | agent.read |
| `resources.get_items` | GET | `/api/resources/items` | faculty, hod, admin, sysadmin, student | read | agent.read |
| `resources.get_items_search` | GET | `/api/resources/items/search` | faculty, hod, admin, sysadmin, student | read | agent.read |
| `resources.get_permissions` | GET | `/api/resources/permissions` | admin, sysadmin, hod, faculty, student | read | agent.read |
| `resources.get_preview` | GET | `/api/resources/preview` | faculty, hod, admin, sysadmin, student | read | agent.read |
| `resources.get_spaces` | GET | `/api/resources/spaces` | faculty, hod, admin, sysadmin, student | read | agent.read |
| `resources.update_curriculum` | PATCH | `/api/resources/curriculum` | faculty, hod, admin, sysadmin | write | agent.write |
| `resources.update_items` | PATCH | `/api/resources/items` | faculty, hod, admin, sysadmin, student | write | agent.write |

### `role-assessments` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `role_assessments.create_complete` | POST | `/api/role-assessments/complete` | authenticated | write | agent.propose |

### `roles-graph` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `roles_graph.get_roles_graph` | GET | `/api/roles-graph` | sysadmin, admin, principal, vice_principal | read | agent.read |

### `rules` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `rules.create_rules` | POST | `/api/rules` | admin+sysadmin *(default)* | write | agent.propose |
| `rules.get_rules` | GET | `/api/rules` | admin+sysadmin *(default)* | read | agent.read |

### `scans` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `scans.create_apply` | POST | `/api/scans/apply` | admin, sysadmin, hod, principal | write | agent.propose |
| `scans.create_extract` | POST | `/api/scans/extract` | admin, sysadmin, hod, principal | write | agent.propose |

### `schedules` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `schedules.create_exceptions` | POST | `/api/schedules/exceptions` | supervisor, principal, admin, sysadmin | write | agent.propose |
| `schedules.get_exceptions` | GET | `/api/schedules/exceptions` | operator, supervisor, faculty, hod, principal, admin, sysadmin | read | agent.read |

### `security` — 32 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `security.create_locations` | POST | `/api/security/locations` | supervisor, hostel_manager, principal, admin, sysadmin | write | agent.propose |
| `security.create_notify` | POST | `/api/security/notify` | supervisor, principal, admin, sysadmin | write | agent.propose |
| `security.create_ping` | POST | `/api/security/ping` | operator | write | agent.propose |
| `security.create_posts` | POST | `/api/security/posts` | supervisor, admin, sysadmin | write | agent.propose |
| `security.create_presence_ping` | POST | `/api/security/presence-ping` | student, staff, worker, operator, supervisor, admin, sysadmin | write | agent.propose |
| `security.create_protocols` | POST | `/api/security/protocols` | supervisor, principal, admin, sysadmin | write | agent.propose |
| `security.create_shifts_extra` | POST | `/api/security/shifts/extra` | supervisor, admin, sysadmin | write | agent.propose |
| `security.create_shifts_handover` | POST | `/api/security/shifts/handover` | operator, supervisor, admin, sysadmin | write | agent.propose |
| `security.create_shifts_handover_id_accept` | POST | `/api/security/shifts/handover/[id]/accept` | operator, supervisor, admin, sysadmin | write | agent.propose |
| `security.create_shifts_id_assignments` | POST | `/api/security/shifts/[id]/assignments` | supervisor, admin, sysadmin | write | agent.propose |
| `security.create_shifts_id_close` | POST | `/api/security/shifts/[id]/close` | supervisor, admin, sysadmin | write | agent.propose |
| `security.create_shifts_publish` | POST | `/api/security/shifts/publish` | supervisor, admin, sysadmin | write | agent.propose |
| `security.create_shifts_templates` | POST | `/api/security/shifts/templates` | supervisor, admin, sysadmin | write | agent.propose |
| `security.delete_locations` | DELETE | `/api/security/locations` | supervisor, admin, sysadmin | write | agent.write |
| `security.delete_posts` | DELETE | `/api/security/posts` | supervisor, admin, sysadmin | write | agent.write |
| `security.delete_shifts_id_assignments_aid` | DELETE | `/api/security/shifts/[id]/assignments/[aid]` | supervisor, admin, sysadmin | write | agent.write |
| `security.get_gates_gate_d_logs` | GET | `/api/security/gates/[gateId]/logs` | operator, supervisor, principal, hod, dean, admin, sysadmin | sensitive_read | agent.read |
| `security.get_gates_gate_d_logs.csv` | GET | `/api/security/gates/[gateId]/logs.csv` | operator, supervisor, principal, hod, dean, admin, sysadmin | sensitive_read | agent.read |
| `security.get_live` | GET | `/api/security/live` | supervisor, principal, hod, dean, admin, sysadmin | sensitive_read | agent.read |
| `security.get_locations` | GET | `/api/security/locations` | student, worker, operator, supervisor, hostel_manager, principal, admin, sysadmin | sensitive_read | agent.read |
| `security.get_posts` | GET | `/api/security/posts` | operator, supervisor, admin, sysadmin | sensitive_read | agent.read |
| `security.get_protocols` | GET | `/api/security/protocols` | operator, supervisor, principal, admin, sysadmin | sensitive_read | agent.read |
| `security.get_shifts` | GET | `/api/security/shifts` | supervisor, admin, sysadmin | sensitive_read | agent.read |
| `security.get_shifts_handover` | GET | `/api/security/shifts/handover` | operator, supervisor, principal, admin, sysadmin | sensitive_read | agent.read |
| `security.get_shifts_id_assignments` | GET | `/api/security/shifts/[id]/assignments` | supervisor, admin, sysadmin | sensitive_read | agent.read |
| `security.get_shifts_pending_slots` | GET | `/api/security/shifts/pending-slots` | supervisor, principal, hod, dean, admin, sysadmin | sensitive_read | agent.read |
| `security.get_shifts_templates` | GET | `/api/security/shifts/templates` | supervisor, admin, sysadmin | sensitive_read | agent.read |
| `security.get_stats` | GET | `/api/security/stats` | supervisor, principal, hod, dean, admin, sysadmin | sensitive_read | agent.read |
| `security.update_locations` | PATCH | `/api/security/locations` | supervisor, admin, sysadmin | write | agent.write |
| `security.update_posts` | PATCH | `/api/security/posts` | supervisor, admin, sysadmin | write | agent.write |
| `security.update_shifts_id_assignments_aid` | PATCH | `/api/security/shifts/[id]/assignments/[aid]` | supervisor, admin, sysadmin | write | agent.write |
| `security.update_shifts_templates` | PATCH | `/api/security/shifts/templates` | supervisor, admin, sysadmin | write | agent.write |

### `sos` — 10 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `sos.create_id_cancel` | POST | `/api/sos/[id]/cancel` | student | write | agent.propose |
| `sos.create_id_dispatch_did_accept` | POST | `/api/sos/[id]/dispatch/[did]/accept` | operator, supervisor | write | agent.propose |
| `sos.create_id_dispatch_did_cleared` | POST | `/api/sos/[id]/dispatch/[did]/cleared` | operator, supervisor | write | agent.propose |
| `sos.create_id_dispatch_did_decline` | POST | `/api/sos/[id]/dispatch/[did]/decline` | operator, supervisor | write | agent.propose |
| `sos.create_id_dispatch_did_en_route` | POST | `/api/sos/[id]/dispatch/[did]/en_route` | operator, supervisor | write | agent.propose |
| `sos.create_id_dispatch_did_on_scene` | POST | `/api/sos/[id]/dispatch/[did]/on_scene` | operator, supervisor | write | agent.propose |
| `sos.create_id_note` | POST | `/api/sos/[id]/note` | operator, supervisor, admin, sysadmin | write | agent.propose |
| `sos.create_sos` | POST | `/api/sos` | student | write | agent.propose |
| `sos.get_id` | GET | `/api/sos/[id]` | student, operator, supervisor, admin, sysadmin | read | agent.read |
| `sos.get_me` | GET | `/api/sos/me` | student, operator, supervisor, admin, sysadmin | read | agent.read |

### `staff` — 36 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `staff.create_ai_attendance_execute` | POST | `/api/staff/ai/attendance/execute` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_ai_attendance_prepare` | POST | `/api/staff/ai/attendance/prepare` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_ai_confirm` | POST | `/api/staff/ai/confirm` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_ai_duties_execute` | POST | `/api/staff/ai/duties/execute` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_ai_duties_prepare` | POST | `/api/staff/ai/duties/prepare` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_ai_evidence` | POST | `/api/staff/ai/evidence` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_ai_requests_execute` | POST | `/api/staff/ai/requests/execute` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_ai_requests_prepare` | POST | `/api/staff/ai/requests/prepare` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_attendance_check_in` | POST | `/api/staff/attendance/check-in` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_attendance_check_out` | POST | `/api/staff/attendance/check-out` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_attendance_missed_scan` | POST | `/api/staff/attendance/missed-scan` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_circulars_announcement_d_acknowledge` | POST | `/api/staff/circulars/[announcementId]/acknowledge` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_import` | POST | `/api/staff/import` | admin, sysadmin, hod | write | agent.propose |
| `staff.create_notifications` | POST | `/api/staff/notifications` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_requests` | POST | `/api/staff/requests` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_requests_request_d_action` | POST | `/api/staff/requests/[requestId]/action` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_tasks_task_d_action` | POST | `/api/staff/tasks/[taskId]/action` | staff, admin, sysadmin | write | agent.propose |
| `staff.create_workplace` | POST | `/api/staff/workplace` | admin, sysadmin | write | agent.propose |
| `staff.get_ai_mission_mission_d` | GET | `/api/staff/ai/mission/[missionId]` | staff, admin, sysadmin | read | agent.read |
| `staff.get_attendance` | GET | `/api/staff/attendance` | admin, sysadmin, hod, faculty, staff, principal, supervisor | read | agent.read |
| `staff.get_attendance_exceptions` | GET | `/api/staff/attendance-exceptions` | admin, sysadmin, hod, faculty, staff, principal, vice_principal, supervisor | read | agent.read |
| `staff.get_attendance_intervals` | GET | `/api/staff/attendance-intervals` | admin, sysadmin, hod, faculty, staff, principal, supervisor | read | agent.read |
| `staff.get_attendance_movement` | GET | `/api/staff/attendance/movement` | staff, admin, sysadmin | read | agent.read |
| `staff.get_circulars` | GET | `/api/staff/circulars` | staff, admin, sysadmin | read | agent.read |
| `staff.get_history` | GET | `/api/staff/history` | admin, sysadmin, staff, faculty | read | agent.read |
| `staff.get_my_day` | GET | `/api/staff/my-day` | staff, admin, sysadmin | read | agent.read |
| `staff.get_notifications` | GET | `/api/staff/notifications` | staff, admin, sysadmin | read | agent.read |
| `staff.get_profile` | GET | `/api/staff/profile` | staff, admin, sysadmin | read | agent.read |
| `staff.get_requests` | GET | `/api/staff/requests` | staff, admin, sysadmin | read | agent.read |
| `staff.get_requests_status` | GET | `/api/staff/requests-status` | admin, sysadmin, staff, faculty | read | agent.read |
| `staff.get_roster` | GET | `/api/staff/roster` | **NONE** 🔴 | read | agent.read |
| `staff.get_stats` | GET | `/api/staff/stats` | admin, sysadmin, hod, faculty, staff | read | agent.read |
| `staff.get_tasks_list` | GET | `/api/staff/tasks/list` | staff, admin, sysadmin | read | agent.read |
| `staff.get_tasks_task_d` | GET | `/api/staff/tasks/[taskId]` | staff, admin, sysadmin | read | agent.read |
| `staff.get_workplace` | GET | `/api/staff/workplace` | staff, admin, sysadmin | read | agent.read |
| `staff.replace_profile` | PUT | `/api/staff/profile` | staff, admin, sysadmin | write | agent.write |

### `student` — 56 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `student.create_academic_plan` | POST | `/api/student/academic-plan` | student | write | agent.propose |
| `student.create_assignments_id_dispute` | POST | `/api/student/assignments/[id]/dispute` | authenticated | write | agent.propose |
| `student.create_attendance_condonation` | POST | `/api/student/attendance/condonation` | student | write | agent.propose |
| `student.create_attendance_dispute` | POST | `/api/student/attendance/dispute` | student | write | agent.propose |
| `student.create_attendance_live` | POST | `/api/student/attendance/live` | student | write | agent.propose |
| `student.create_curfew_acknowledge` | POST | `/api/student/curfew-acknowledge` | student | write | agent.propose |
| `student.create_emergency_alert` | POST | `/api/student/emergency-alert` | authenticated | write | agent.propose |
| `student.create_facility_feedback` | POST | `/api/student/facility-feedback` | student | write | agent.propose |
| `student.create_fees` | POST | `/api/student/fees` | student, admin, sysadmin | write | agent.propose |
| `student.create_guardian_link` | POST | `/api/student/guardian-link` | authenticated | write | agent.propose |
| `student.create_leave` | POST | `/api/student/leave` | student | write | agent.propose |
| `student.create_marks_dispute` | POST | `/api/student/marks/dispute` | authenticated | write | agent.propose |
| `student.create_meal_opt_out` | POST | `/api/student/meal-opt-out` | authenticated | write | agent.propose |
| `student.create_parent_visits` | POST | `/api/student/parent-visits` | student | write | agent.propose |
| `student.create_period_feedback` | POST | `/api/student/period-feedback` | student | write | agent.propose |
| `student.create_registration` | POST | `/api/student/registration` | student | write | agent.propose |
| `student.create_registration_upload` | POST | `/api/student/registration/upload` | student | write | agent.propose |
| `student.create_security_presence` | POST | `/api/student/security-presence` | student | write | agent.propose |
| `student.delete_meal_opt_out_id` | DELETE | `/api/student/meal-opt-out/[id]` | admin+sysadmin *(default)* | write | agent.write |
| `student.get_academic_plan` | GET | `/api/student/academic-plan` | student | read | agent.read |
| `student.get_assignments` | GET | `/api/student/assignments` | admin+sysadmin *(default)* | read | agent.read |
| `student.get_attendance` | GET | `/api/student/attendance` | student | read | agent.read |
| `student.get_attendance_calendar` | GET | `/api/student/attendance-calendar` | student, parent, guardian | read | agent.read |
| `student.get_attendance_condonation` | GET | `/api/student/attendance/condonation` | student | read | agent.read |
| `student.get_attendance_heatmap` | GET | `/api/student/attendance/heatmap` | student | read | agent.read |
| `student.get_attendance_live` | GET | `/api/student/attendance/live` | student | read | agent.read |
| `student.get_attendance_logs` | GET | `/api/student/attendance/logs` | student | read | agent.read |
| `student.get_attendance_overview` | GET | `/api/student/attendance/overview` | student | read | agent.read |
| `student.get_attendance_threshold` | GET | `/api/student/attendance/threshold` | student | read | agent.read |
| `student.get_capabilities` | GET | `/api/student/capabilities` | student | read | agent.read |
| `student.get_class_confirmations_today` | GET | `/api/student/class-confirmations/today` | student | read | agent.read |
| `student.get_dashboard` | GET | `/api/student/dashboard` | student | read | agent.read |
| `student.get_facility_feedback` | GET | `/api/student/facility-feedback` | student | read | agent.read |
| `student.get_fees` | GET | `/api/student/fees` | student, parent, guardian, admin, sysadmin | read | agent.read |
| `student.get_guardian` | GET | `/api/student/guardian` | admin+sysadmin *(default)* | read | agent.read |
| `student.get_guardian_link` | GET | `/api/student/guardian-link` | admin+sysadmin *(default)* | read | agent.read |
| `student.get_insights` | GET | `/api/student/insights` | student, admin, sysadmin | read | agent.read |
| `student.get_leave` | GET | `/api/student/leave` | student | read | agent.read |
| `student.get_library` | GET | `/api/student/library` | student, admin, sysadmin | read | agent.read |
| `student.get_marks` | GET | `/api/student/marks` | student, parent, guardian, hod, admin, sysadmin | read | agent.read |
| `student.get_me_class` | GET | `/api/student/me/class` | admin+sysadmin *(default)* | read | agent.read |
| `student.get_meal_opt_out` | GET | `/api/student/meal-opt-out` | admin+sysadmin *(default)* | read | agent.read |
| `student.get_mentor` | GET | `/api/student/mentor` | student | read | agent.read |
| `student.get_mess_bill` | GET | `/api/student/mess-bill` | admin+sysadmin *(default)* | read | agent.read |
| `student.get_next_exam` | GET | `/api/student/next-exam` | admin+sysadmin *(default)* | read | agent.read |
| `student.get_parent_visits` | GET | `/api/student/parent-visits` | student | read | agent.read |
| `student.get_pass_profile` | GET | `/api/student/pass-profile` | student | read | agent.read |
| `student.get_period_feedback` | GET | `/api/student/period-feedback` | student | read | agent.read |
| `student.get_registration` | GET | `/api/student/registration` | student | read | agent.read |
| `student.get_scholarships` | GET | `/api/student/scholarships` | student, parent, guardian, admin, sysadmin | read | agent.read |
| `student.get_session_distribution` | GET | `/api/student/session-distribution` | student | sensitive_read | agent.read |
| `student.get_session_overview` | GET | `/api/student/session-overview` | student | sensitive_read | agent.read |
| `student.get_state` | GET | `/api/student/state` | student, admin, sysadmin | read | agent.read |
| `student.get_subject_detail` | GET | `/api/student/subject-detail` | student | read | agent.read |
| `student.get_timetable` | GET | `/api/student/timetable` | authenticated | read | agent.read |
| `student.update_identity` | PATCH | `/api/student/identity` | authenticated | write | agent.write |

### `students` — 16 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `students.create_id_movement_stop` | POST | `/api/students/[id]/movement-stop` | admin, sysadmin, principal, supervisor, deputy_warden, hostel_manager | write | agent.propose |
| `students.delete_id` | DELETE | `/api/students/[id]` | sysadmin | write | agent.write |
| `students.get_extended_absence` | GET | `/api/students/extended-absence` | student, faculty, staff, hod, oie, admin, sysadmin, supervisor, exam_superintendent, vice_principal, principal | read | agent.read |
| `students.get_id` | GET | `/api/students/[id]` | admin, sysadmin, student | read | agent.read |
| `students.get_id_academic_history` | GET | `/api/students/[id]/academic-history` | admin, sysadmin | read | agent.read |
| `students.get_id_attendance` | GET | `/api/students/[id]/attendance` | hod, dean, principal, vice_principal, supervisor, deputy_warden, hostel_manager, admin, sysadmin, faculty, staff, caretaker | read | agent.read |
| `students.get_id_history` | GET | `/api/students/[id]/history` | admin, sysadmin, student | read | agent.read |
| `students.get_id_movements` | GET | `/api/students/[id]/movements` | hod, dean, principal, vice_principal, supervisor, guardian, parent, admin, sysadmin | read | agent.read |
| `students.get_id_overview` | GET | `/api/students/[id]/overview` | admin, sysadmin, principal, vice_principal, hod, dean, supervisor | read | agent.read |
| `students.get_me_class` | GET | `/api/students/me/class` | student, admin, sysadmin | read | agent.read |
| `students.get_me_guardian` | GET | `/api/students/me/guardian` | admin+sysadmin *(default)* | read | agent.read |
| `students.get_qr_token` | GET | `/api/students/qr-token` | student | sensitive_read | agent.read |
| `students.get_stats` | GET | `/api/students/stats` | admin, sysadmin, hod, faculty, staff, supervisor | read | agent.read |
| `students.get_students` | GET | `/api/students` | admin, sysadmin, parent, guardian, principal, vice_principal, supervisor, hod, faculty | read | agent.read |
| `students.get_weekly_attendance` | GET | `/api/students/weekly-attendance` | student, faculty, staff, hod, admin, sysadmin, supervisor, exam_superintendent, vice_principal, principal | read | agent.read |
| `students.update_id` | PATCH | `/api/students/[id]` | admin, sysadmin | write | agent.write |

### `supervisor` — 46 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `supervisor.create_assistance` | POST | `/api/supervisor/assistance` | ROLES | write | agent.propose |
| `supervisor.create_claim_codes` | POST | `/api/supervisor/claim-codes` | supervisor, sysadmin | write | agent.propose |
| `supervisor.create_feedback` | POST | `/api/supervisor/feedback` | supervisor, admin, sysadmin | write | agent.propose |
| `supervisor.create_gates_devices_replace` | POST | `/api/supervisor/gates/devices/replace` | supervisor, admin, sysadmin | write | agent.propose |
| `supervisor.create_guard_posts` | POST | `/api/supervisor/guard-posts` | supervisor, admin, sysadmin | write | agent.propose |
| `supervisor.create_shift` | POST | `/api/supervisor/shift` | supervisor, principal, admin, sysadmin | write | agent.propose |
| `supervisor.create_shift_handover` | POST | `/api/supervisor/shift/handover` | HANDOVER_ROLES | write | agent.propose |
| `supervisor.create_team_assignments` | POST | `/api/supervisor/team/assignments` | ROLES | write | agent.propose |
| `supervisor.create_visitors_pre_register` | POST | `/api/supervisor/visitors/pre-register` | operator, supervisor, admin, sysadmin, faculty, staff | write | agent.propose |
| `supervisor.create_visitors_watchlist` | POST | `/api/supervisor/visitors/watchlist` | supervisor, admin, sysadmin | write | agent.propose |
| `supervisor.delete_claim_codes` | DELETE | `/api/supervisor/claim-codes` | supervisor, sysadmin | write | agent.write |
| `supervisor.delete_guard_posts` | DELETE | `/api/supervisor/guard-posts` | supervisor, admin, sysadmin | write | agent.write |
| `supervisor.get_assignees` | GET | `/api/supervisor/assignees` | supervisor, admin, sysadmin, principal | read | agent.read |
| `supervisor.get_assistance` | GET | `/api/supervisor/assistance` | ROLES | read | agent.read |
| `supervisor.get_claim_codes` | GET | `/api/supervisor/claim-codes` | supervisor, sysadmin | read | agent.read |
| `supervisor.get_coverage_summary` | GET | `/api/supervisor/coverage-summary` | admin+sysadmin *(default)* | read | agent.read |
| `supervisor.get_curfew` | GET | `/api/supervisor/curfew` | ROLES | read | agent.read |
| `supervisor.get_dashboard` | GET | `/api/supervisor/dashboard` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_escalations` | GET | `/api/supervisor/escalations` | supervisor, admin, sysadmin, principal | read | agent.read |
| `supervisor.get_exceptions` | GET | `/api/supervisor/exceptions` | ROLES | read | agent.read |
| `supervisor.get_feedback` | GET | `/api/supervisor/feedback` | supervisor, admin, sysadmin, principal | read | agent.read |
| `supervisor.get_gate_live` | GET | `/api/supervisor/gate-live` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_gates_hardware_health` | GET | `/api/supervisor/gates/hardware-health` | supervisor, admin, sysadmin | read | agent.read |
| `supervisor.get_gates_headcount` | GET | `/api/supervisor/gates/headcount` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_guard_posts` | GET | `/api/supervisor/guard-posts` | supervisor, admin, sysadmin | read | agent.read |
| `supervisor.get_guard_posts_audit` | GET | `/api/supervisor/guard-posts/audit` | supervisor, admin, sysadmin | sensitive_read | agent.read |
| `supervisor.get_guards_live` | GET | `/api/supervisor/guards/live` | supervisor, admin, sysadmin | read | agent.read |
| `supervisor.get_location_map` | GET | `/api/supervisor/location-map` | ROLES | read | agent.read |
| `supervisor.get_reports_csv` | GET | `/api/supervisor/reports/csv` | ROLES | read | agent.read |
| `supervisor.get_retention` | GET | `/api/supervisor/retention` | supervisor, principal, admin, sysadmin | sensitive_read | agent.read |
| `supervisor.get_security_presence_history` | GET | `/api/supervisor/security-presence/history` | supervisor, admin, sysadmin | sensitive_read | agent.read |
| `supervisor.get_shift` | GET | `/api/supervisor/shift` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_shift_handover` | GET | `/api/supervisor/shift/handover` | HANDOVER_ROLES | read | agent.read |
| `supervisor.get_shift_history` | GET | `/api/supervisor/shift/history` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_shift_live` | GET | `/api/supervisor/shift/live` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_team_assignments` | GET | `/api/supervisor/team/assignments` | ROLES | read | agent.read |
| `supervisor.get_team_posts` | GET | `/api/supervisor/team/posts` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_team_roster` | GET | `/api/supervisor/team-roster` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_team_shifts` | GET | `/api/supervisor/team/shifts` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_team_workers` | GET | `/api/supervisor/team/workers` | supervisor, principal, admin, sysadmin | read | agent.read |
| `supervisor.get_visitors_overstay` | GET | `/api/supervisor/visitors/overstay` | supervisor, admin, sysadmin | read | agent.read |
| `supervisor.get_visitors_pre_register` | GET | `/api/supervisor/visitors/pre-register` | operator, supervisor, admin, sysadmin, faculty, staff | read | agent.read |
| `supervisor.get_visitors_watchlist` | GET | `/api/supervisor/visitors/watchlist` | supervisor, admin, sysadmin | read | agent.read |
| `supervisor.get_workers` | GET | `/api/supervisor/workers` | ROLES | read | agent.read |
| `supervisor.get_workers_id` | GET | `/api/supervisor/workers/[id]` | ROLES | read | agent.read |
| `supervisor.update_guard_posts` | PATCH | `/api/supervisor/guard-posts` | supervisor, admin, sysadmin | write | agent.write |

### `support` — 5 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `support.create_tickets` | POST | `/api/support/tickets` | sysadmin, admin, operator, faculty, student, parent, principal, staff | write | agent.propose |
| `support.create_tickets_id_comments` | POST | `/api/support/tickets/[id]/comments` | sysadmin, admin, operator, faculty, student, parent, principal, staff | write | agent.propose |
| `support.get_tickets` | GET | `/api/support/tickets` | sysadmin, admin, operator, faculty, student, parent, principal, staff | read | agent.read |
| `support.get_tickets_id_comments` | GET | `/api/support/tickets/[id]/comments` | sysadmin, admin, operator, faculty, student, parent, principal, staff | read | agent.read |
| `support.update_tickets_id` | PATCH | `/api/support/tickets/[id]` | authenticated | write | agent.write |

### `sysadmin` — 95 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `sysadmin.create_actions_id_approve` | POST | `/api/sysadmin/actions/[id]/approve` | sysadmin | write | agent.propose |
| `sysadmin.create_adapters_upsert_or_test` | POST | `/api/sysadmin/adapters/upsert-or-test` | sysadmin | write | agent.propose |
| `sysadmin.create_agent_executions_id_cancel` | POST | `/api/sysadmin/agent-executions/[id]/cancel` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_agent_executions_kill_switch` | POST | `/api/sysadmin/agent-executions/kill-switch` | sysadmin | write | agent.propose |
| `sysadmin.create_agent_executions_launch` | POST | `/api/sysadmin/agent-executions/launch` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_approvals_two_person` | POST | `/api/sysadmin/approvals/two-person` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_assignments` | POST | `/api/sysadmin/assignments` | authenticated | write | agent.propose |
| `sysadmin.create_autonomous_cejos` | POST | `/api/sysadmin/autonomous-cejos` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_autopilot` | POST | `/api/sysadmin/autopilot` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_backup_maintenance_center` | POST | `/api/sysadmin/backup-maintenance-center` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_backup_repo` | POST | `/api/sysadmin/backup-repo` | SYSADMIN | write | agent.propose |
| `sysadmin.create_bot_anomaly` | POST | `/api/sysadmin/bot/anomaly` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_center` | POST | `/api/sysadmin/center` | sysadmin | write | agent.propose |
| `sysadmin.create_drills_rearm` | POST | `/api/sysadmin/drills/rearm` | **NONE** 🔴 | write | agent.propose |
| `sysadmin.create_drills_rearm_id_approve` | POST | `/api/sysadmin/drills/rearm/[id]/approve` | **NONE** 🔴 | write | agent.propose |
| `sysadmin.create_form_schemas` | POST | `/api/sysadmin/form-schemas` | sysadmin | write | agent.propose |
| `sysadmin.create_harness` | POST | `/api/sysadmin/harness` | sysadmin | write | agent.propose |
| `sysadmin.create_intelligence_actions` | POST | `/api/sysadmin/intelligence/actions` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_model_gateway_presets` | POST | `/api/sysadmin/model-gateway/presets` | sysadmin | write | agent.propose |
| `sysadmin.create_model_gateway_providers` | POST | `/api/sysadmin/model-gateway/providers` | sysadmin | write | agent.propose |
| `sysadmin.create_operations` | POST | `/api/sysadmin/operations` | sysadmin | write | agent.propose |
| `sysadmin.create_outbox_replay` | POST | `/api/sysadmin/outbox/replay` | sysadmin | write | agent.propose |
| `sysadmin.create_policy_console` | POST | `/api/sysadmin/policy-console` | sysadmin, admin, oie, principal | write | agent.propose |
| `sysadmin.create_policy_console_dry_run_verify` | POST | `/api/sysadmin/policy-console/dry-run-verify` | sysadmin, admin, oie | write | agent.propose |
| `sysadmin.create_quorum_cosign` | POST | `/api/sysadmin/quorum/cosign` | sysadmin | write | agent.propose |
| `sysadmin.create_recovery` | POST | `/api/sysadmin/recovery` | SYSADMIN | write | agent.propose |
| `sysadmin.create_regulation_clone` | POST | `/api/sysadmin/regulation/clone` | sysadmin, admin, principal, oie | write | agent.propose |
| `sysadmin.create_regulations_clone` | POST | `/api/sysadmin/regulations/clone` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_runtime_update` | POST | `/api/sysadmin/runtime/update` | sysadmin | write | agent.propose |
| `sysadmin.create_s5_power_schedule` | POST | `/api/sysadmin/s5-power-schedule` | sysadmin | write | agent.propose |
| `sysadmin.create_sentinel_incidents` | POST | `/api/sysadmin/sentinel/incidents` | authenticated | write | agent.propose |
| `sysadmin.create_storage_devices` | POST | `/api/sysadmin/storage-devices` | SYSADMIN | write | agent.propose |
| `sysadmin.create_topology` | POST | `/api/sysadmin/topology` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_topology_execute` | POST | `/api/sysadmin/topology/execute` | sysadmin | write | agent.propose |
| `sysadmin.create_topology_manage` | POST | `/api/sysadmin/topology/manage` | sysadmin, admin | write | agent.propose |
| `sysadmin.create_workspace_presets` | POST | `/api/sysadmin/workspace-presets` | sysadmin | write | agent.propose |
| `sysadmin.delete_assignments_id` | DELETE | `/api/sysadmin/assignments/[id]` | authenticated | write | agent.write |
| `sysadmin.get_actions` | GET | `/api/sysadmin/actions` | sysadmin, admin | read | agent.read |
| `sysadmin.get_agent_executions` | GET | `/api/sysadmin/agent-executions` | sysadmin, admin | read | agent.read |
| `sysadmin.get_agent_executions_kill_switch` | GET | `/api/sysadmin/agent-executions/kill-switch` | sysadmin | read | agent.read |
| `sysadmin.get_agent_traces` | GET | `/api/sysadmin/agent-traces` | sysadmin, admin | read | agent.read |
| `sysadmin.get_application_health` | GET | `/api/sysadmin/application-health` | sysadmin, admin | read | agent.read |
| `sysadmin.get_approvals_two_person` | GET | `/api/sysadmin/approvals/two-person` | sysadmin, admin | read | agent.read |
| `sysadmin.get_assignments` | GET | `/api/sysadmin/assignments` | authenticated | read | agent.read |
| `sysadmin.get_assignments_id_history` | GET | `/api/sysadmin/assignments/[id]/history` | authenticated | read | agent.read |
| `sysadmin.get_automation_controls` | GET | `/api/sysadmin/automation-controls` | sysadmin | read | agent.read |
| `sysadmin.get_autonomous_cejos` | GET | `/api/sysadmin/autonomous-cejos` | sysadmin, admin | read | agent.read |
| `sysadmin.get_autopilot` | GET | `/api/sysadmin/autopilot` | sysadmin, admin | read | agent.read |
| `sysadmin.get_autopilot_universityos` | GET | `/api/sysadmin/autopilot/universityos` | sysadmin, admin | read | agent.read |
| `sysadmin.get_backup_maintenance_center` | GET | `/api/sysadmin/backup-maintenance-center` | sysadmin, admin | sensitive_read | agent.read |
| `sysadmin.get_backup_repo` | GET | `/api/sysadmin/backup-repo` | SYSADMIN | sensitive_read | agent.read |
| `sysadmin.get_backup_status` | GET | `/api/sysadmin/backup-status` | sysadmin, admin | sensitive_read | agent.read |
| `sysadmin.get_bot_anomaly` | GET | `/api/sysadmin/bot/anomaly` | sysadmin, admin | read | agent.read |
| `sysadmin.get_center` | GET | `/api/sysadmin/center` | sysadmin | read | agent.read |
| `sysadmin.get_conduct` | GET | `/api/sysadmin/conduct` | sysadmin | read | agent.read |
| `sysadmin.get_database_health` | GET | `/api/sysadmin/database-health` | sysadmin, admin | read | agent.read |
| `sysadmin.get_deployments` | GET | `/api/sysadmin/deployments` | sysadmin, admin | read | agent.read |
| `sysadmin.get_domains_monthly_review` | GET | `/api/sysadmin/domains/monthly-review` | sysadmin, admin | read | agent.read |
| `sysadmin.get_drills` | GET | `/api/sysadmin/drills` | sysadmin | read | agent.read |
| `sysadmin.get_drills_rearm` | GET | `/api/sysadmin/drills/rearm` | **NONE** 🔴 | read | agent.read |
| `sysadmin.get_feature_flags` | GET | `/api/sysadmin/feature-flags` | admin+sysadmin *(default)* | read | agent.read |
| `sysadmin.get_forecasts` | GET | `/api/sysadmin/forecasts` | sysadmin, admin | read | agent.read |
| `sysadmin.get_grafana_embed` | GET | `/api/sysadmin/grafana/embed` | sysadmin, admin | read | agent.read |
| `sysadmin.get_infrastructure` | GET | `/api/sysadmin/infrastructure` | sysadmin, admin | read | agent.read |
| `sysadmin.get_intelligence` | GET | `/api/sysadmin/intelligence` | sysadmin, admin | read | agent.read |
| `sysadmin.get_logs` | GET | `/api/sysadmin/logs` | sysadmin, admin | read | agent.read |
| `sysadmin.get_loki_logs` | GET | `/api/sysadmin/loki-logs` | sysadmin, admin | read | agent.read |
| `sysadmin.get_memory_graph` | GET | `/api/sysadmin/memory-graph` | sysadmin, admin | read | agent.read |
| `sysadmin.get_mess_overview` | GET | `/api/sysadmin/mess/overview` | sysadmin, admin | read | agent.read |
| `sysadmin.get_model_gateway_presets` | GET | `/api/sysadmin/model-gateway/presets` | sysadmin, admin | read | agent.read |
| `sysadmin.get_model_gateway_providers` | GET | `/api/sysadmin/model-gateway/providers` | sysadmin, admin | read | agent.read |
| `sysadmin.get_modules` | GET | `/api/sysadmin/modules` | sysadmin, admin | read | agent.read |
| `sysadmin.get_network` | GET | `/api/sysadmin/network` | sysadmin, admin | read | agent.read |
| `sysadmin.get_operations_agent_status` | GET | `/api/sysadmin/operations/agent-status` | sysadmin, admin | read | agent.read |
| `sysadmin.get_policy_console` | GET | `/api/sysadmin/policy-console` | sysadmin, admin, oie, principal | read | agent.read |
| `sysadmin.get_recovery` | GET | `/api/sysadmin/recovery` | SYSADMIN | read | agent.read |
| `sysadmin.get_redis` | GET | `/api/sysadmin/redis` | sysadmin, admin | read | agent.read |
| `sysadmin.get_redis_worker` | GET | `/api/sysadmin/redis-worker` | sysadmin, admin | read | agent.read |
| `sysadmin.get_rls_drift` | GET | `/api/sysadmin/rls/drift` | sysadmin | read | agent.read |
| `sysadmin.get_s5_power_schedule` | GET | `/api/sysadmin/s5-power-schedule` | sysadmin | read | agent.read |
| `sysadmin.get_security_posture` | GET | `/api/sysadmin/security-posture` | sysadmin, admin | sensitive_read | agent.read |
| `sysadmin.get_sentinel_incidents` | GET | `/api/sysadmin/sentinel/incidents` | admin+sysadmin *(default)* | read | agent.read |
| `sysadmin.get_sentinel_rules` | GET | `/api/sysadmin/sentinel/rules` | admin+sysadmin *(default)* | read | agent.read |
| `sysadmin.get_sentinel_sweep` | GET | `/api/sysadmin/sentinel/sweep` | admin+sysadmin *(default)* | read | agent.read |
| `sysadmin.get_services` | GET | `/api/sysadmin/services` | sysadmin, admin | read | agent.read |
| `sysadmin.get_sso_role_mapping` | GET | `/api/sysadmin/sso/role-mapping` | admin+sysadmin *(default)* | sensitive_read | agent.read |
| `sysadmin.get_state` | GET | `/api/sysadmin/state` | sysadmin | read | agent.read |
| `sysadmin.get_storage_devices` | GET | `/api/sysadmin/storage-devices` | SYSADMIN | read | agent.read |
| `sysadmin.get_topology` | GET | `/api/sysadmin/topology` | sysadmin, admin | read | agent.read |
| `sysadmin.get_usb_discovery` | GET | `/api/sysadmin/usb-discovery` | SYSADMIN | read | agent.read |
| `sysadmin.get_worker_jobs` | GET | `/api/sysadmin/worker-jobs` | sysadmin, admin | read | agent.read |
| `sysadmin.get_workspace_presets` | GET | `/api/sysadmin/workspace-presets` | sysadmin | read | agent.read |
| `sysadmin.update_actions_id` | PATCH | `/api/sysadmin/actions/[id]` | sysadmin, admin | write | agent.write |
| `sysadmin.update_assignments_id` | PATCH | `/api/sysadmin/assignments/[id]` | authenticated | write | agent.write |
| `sysadmin.update_automation_controls_id` | PATCH | `/api/sysadmin/automation-controls/[id]` | sysadmin | write | agent.write |

### `system` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `system.get_config` | GET | `/api/system/config` | admin, sysadmin | read | agent.read |
| `system.update_config` | PATCH | `/api/system/config` | admin, sysadmin | write | agent.write |

### `teaching-bindings` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `teaching_bindings.get_teaching_bindings` | GET | `/api/teaching-bindings` | admin+sysadmin *(default)* | read | agent.read |

### `telegram` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `telegram.create_webhook` | POST | `/api/telegram/webhook` | **NONE** 🔴 | write | agent.propose |

### `tpo` — 27 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `tpo.create_alumni_transition` | POST | `/api/tpo/alumni/transition` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_applications` | POST | `/api/tpo/applications` | student, tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_applications_external_open` | POST | `/api/tpo/applications/external-open` | student, tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_applications_id` | POST | `/api/tpo/applications/[id]` | student, tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_approve` | POST | `/api/tpo/approve` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_circular_extractions` | POST | `/api/tpo/circular-extractions` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_companies` | POST | `/api/tpo/companies` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_drives` | POST | `/api/tpo/drives` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_drives_id` | POST | `/api/tpo/drives/[id]` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_drives_id_documents` | POST | `/api/tpo/drives/[id]/documents` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_eligibility_overrides` | POST | `/api/tpo/eligibility/overrides` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_eligibility_run` | POST | `/api/tpo/eligibility/run` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_eligibility_run_async` | POST | `/api/tpo/eligibility/run-async` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.create_notifications_campaign` | POST | `/api/tpo/notifications/campaign` | tpo, admin, sysadmin | write | agent.propose |
| `tpo.get_applications` | GET | `/api/tpo/applications` | tpo, admin, sysadmin, student | read | agent.read |
| `tpo.get_applications_id` | GET | `/api/tpo/applications/[id]` | student, tpo, admin, sysadmin | read | agent.read |
| `tpo.get_circular_extractions` | GET | `/api/tpo/circular-extractions` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_companies` | GET | `/api/tpo/companies` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_dashboard` | GET | `/api/tpo/dashboard` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_drives` | GET | `/api/tpo/drives` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_drives_id` | GET | `/api/tpo/drives/[id]` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_eligibility_me` | GET | `/api/tpo/eligibility/me` | student, tpo, admin, sysadmin | read | agent.read |
| `tpo.get_eligibility_student_id` | GET | `/api/tpo/eligibility/student/[id]` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_eligibility_students` | GET | `/api/tpo/eligibility/students` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_notifications_campaign` | GET | `/api/tpo/notifications/campaign` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_notifications_recipients` | GET | `/api/tpo/notifications/recipients` | tpo, admin, sysadmin | read | agent.read |
| `tpo.get_performance` | GET | `/api/tpo/performance` | tpo, admin, sysadmin | read | agent.read |

### `traits` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `traits.get_context` | GET | `/api/traits/context` | **NONE** 🔴 | read | agent.read |

### `users` — 14 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `users.create_bulk` | POST | `/api/users/bulk` | admin, sysadmin | write | agent.propose |
| `users.create_bulk_commit` | POST | `/api/users/bulk/commit` | admin, sysadmin | write | agent.propose |
| `users.create_bulk_graduate` | POST | `/api/users/bulk-graduate` | sysadmin | write | agent.propose |
| `users.create_bulk_validate` | POST | `/api/users/bulk/validate` | admin, sysadmin | write | agent.propose |
| `users.create_me_export` | POST | `/api/users/me/export` | authenticated | write | agent.propose |
| `users.create_users` | POST | `/api/users` | admin, sysadmin | write | agent.propose |
| `users.delete_id` | DELETE | `/api/users/[id]` | sysadmin | write | agent.write |
| `users.get_bulk_validate` | GET | `/api/users/bulk/validate` | **NONE** 🔴 | read | agent.read |
| `users.get_lookup` | GET | `/api/users/lookup` | admin | read | agent.read |
| `users.get_me_export` | GET | `/api/users/me/export` | admin+sysadmin *(default)* | read | agent.read |
| `users.get_users` | GET | `/api/users` | admin, sysadmin | read | agent.read |
| `users.update_id` | PATCH | `/api/users/[id]` | admin, sysadmin | write | agent.write |
| `users.update_me_gate` | PATCH | `/api/users/me/gate` | operator | write | agent.write |
| `users.update_users` | PATCH | `/api/users` | admin, sysadmin | write | agent.write |

### `v1` — 47 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `v1.create_identity_providers_id_disable` | POST | `/api/v1/identity/providers/[id]/disable` | authenticated | write | agent.propose |
| `v1.create_identity_providers_id_enable` | POST | `/api/v1/identity/providers/[id]/enable` | authenticated | write | agent.propose |
| `v1.create_identity_providers_id_test_connection` | POST | `/api/v1/identity/providers/[id]/test-connection` | authenticated | write | agent.propose |
| `v1.create_identity_providers_id_validate` | POST | `/api/v1/identity/providers/[id]/validate` | authenticated | write | agent.propose |
| `v1.create_identity_provisioning_bulk_update_commit` | POST | `/api/v1/identity/provisioning/bulk-update/commit` | authenticated | write | agent.propose |
| `v1.create_identity_provisioning_bulk_update_preview` | POST | `/api/v1/identity/provisioning/bulk-update/preview` | authenticated | write | agent.propose |
| `v1.create_identity_provisioning_imports_commit` | POST | `/api/v1/identity/provisioning/imports/commit` | authenticated | write | agent.propose |
| `v1.create_identity_provisioning_imports_preview` | POST | `/api/v1/identity/provisioning/imports/preview` | authenticated | write | agent.propose |
| `v1.create_identity_provisioning_imports_validate` | POST | `/api/v1/identity/provisioning/imports/validate` | authenticated | write | agent.propose |
| `v1.create_identity_provisioning_sync_commit` | POST | `/api/v1/identity/provisioning/sync/commit` | authenticated | write | agent.propose |
| `v1.create_identity_provisioning_sync_preview` | POST | `/api/v1/identity/provisioning/sync/preview` | authenticated | write | agent.propose |
| `v1.create_identity_roles` | POST | `/api/v1/identity/roles` | authenticated | write | agent.propose |
| `v1.create_identity_roles_id_permissions` | POST | `/api/v1/identity/roles/[id]/permissions` | authenticated | write | agent.propose |
| `v1.create_identity_users` | POST | `/api/v1/identity/users` | authenticated | write | agent.propose |
| `v1.create_identity_users_id_activate` | POST | `/api/v1/identity/users/[id]/activate` | authenticated | write | agent.propose |
| `v1.create_identity_users_id_deactivate` | POST | `/api/v1/identity/users/[id]/deactivate` | authenticated | write | agent.propose |
| `v1.create_identity_users_id_identities_link` | POST | `/api/v1/identity/users/[id]/identities/link` | authenticated | write | agent.propose |
| `v1.create_identity_users_id_roles` | POST | `/api/v1/identity/users/[id]/roles` | authenticated | write | agent.propose |
| `v1.create_identity_users_id_suspend` | POST | `/api/v1/identity/users/[id]/suspend` | authenticated | write | agent.propose |
| `v1.delete_identity_roles_id_permissions` | DELETE | `/api/v1/identity/roles/[id]/permissions` | authenticated | write | agent.write |
| `v1.delete_identity_users_id_identities_identity_d` | DELETE | `/api/v1/identity/users/[id]/identities/[identityId]` | authenticated | write | agent.write |
| `v1.delete_identity_users_id_roles_role_d` | DELETE | `/api/v1/identity/users/[id]/roles/[roleId]` | authenticated | write | agent.write |
| `v1.get_identity` | GET | `/api/v1/identity` | authenticated | read | agent.read |
| `v1.get_identity_audit_export` | GET | `/api/v1/identity/audit/export` | authenticated | sensitive_read | agent.read |
| `v1.get_identity_dashboard_activity` | GET | `/api/v1/identity/dashboard/activity` | authenticated | read | agent.read |
| `v1.get_identity_dashboard_security` | GET | `/api/v1/identity/dashboard/security` | authenticated | sensitive_read | agent.read |
| `v1.get_identity_dashboard_summary` | GET | `/api/v1/identity/dashboard/summary` | authenticated | read | agent.read |
| `v1.get_identity_permissions` | GET | `/api/v1/identity/permissions` | authenticated | read | agent.read |
| `v1.get_identity_providers` | GET | `/api/v1/identity/providers` | authenticated | read | agent.read |
| `v1.get_identity_providers_id` | GET | `/api/v1/identity/providers/[id]` | authenticated | read | agent.read |
| `v1.get_identity_provisioning_imports` | GET | `/api/v1/identity/provisioning/imports` | authenticated | read | agent.read |
| `v1.get_identity_provisioning_imports_id` | GET | `/api/v1/identity/provisioning/imports/[id]` | authenticated | read | agent.read |
| `v1.get_identity_provisioning_imports_id_errors` | GET | `/api/v1/identity/provisioning/imports/[id]/errors` | authenticated | read | agent.read |
| `v1.get_identity_roles` | GET | `/api/v1/identity/roles` | authenticated | read | agent.read |
| `v1.get_identity_roles_id` | GET | `/api/v1/identity/roles/[id]` | authenticated | read | agent.read |
| `v1.get_identity_roles_id_permissions` | GET | `/api/v1/identity/roles/[id]/permissions` | authenticated | read | agent.read |
| `v1.get_identity_roles_id_users` | GET | `/api/v1/identity/roles/[id]/users` | authenticated | read | agent.read |
| `v1.get_identity_scenarios` | GET | `/api/v1/identity/scenarios` | authenticated | read | agent.read |
| `v1.get_identity_settings` | GET | `/api/v1/identity/settings` | authenticated | read | agent.read |
| `v1.get_identity_users` | GET | `/api/v1/identity/users` | authenticated | read | agent.read |
| `v1.get_identity_users_id` | GET | `/api/v1/identity/users/[id]` | authenticated | read | agent.read |
| `v1.get_identity_users_id_identities` | GET | `/api/v1/identity/users/[id]/identities` | authenticated | read | agent.read |
| `v1.get_identity_users_id_roles` | GET | `/api/v1/identity/users/[id]/roles` | authenticated | read | agent.read |
| `v1.replace_identity_roles_id_permissions` | PUT | `/api/v1/identity/roles/[id]/permissions` | authenticated | write | agent.write |
| `v1.update_identity_providers_id` | PATCH | `/api/v1/identity/providers/[id]` | authenticated | write | agent.write |
| `v1.update_identity_roles_id` | PATCH | `/api/v1/identity/roles/[id]` | authenticated | write | agent.write |
| `v1.update_identity_users_id` | PATCH | `/api/v1/identity/users/[id]` | authenticated | write | agent.write |

### `visitor-passes` — 7 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `visitor_passes.create_pass_d_photo` | POST | `/api/visitor-passes/[passId]/photo` | admin+sysadmin *(default)* | write | agent.propose |
| `visitor_passes.create_pass_d_scan` | POST | `/api/visitor-passes/[passId]/scan` | admin+sysadmin *(default)* | write | agent.propose |
| `visitor_passes.create_validate` | POST | `/api/visitor-passes/validate` | admin+sysadmin *(default)* | write | agent.propose |
| `visitor_passes.create_visitor_passes` | POST | `/api/visitor-passes` | admin+sysadmin *(default)* | write | agent.propose |
| `visitor_passes.get_photo_...key` | GET | `/api/visitor-passes/photo/[...key]` | admin+sysadmin *(default)* | read | agent.read |
| `visitor_passes.get_tokens` | GET | `/api/visitor-passes/tokens` | admin, sysadmin, operator, supervisor | sensitive_read | agent.read |
| `visitor_passes.get_visitor_passes` | GET | `/api/visitor-passes` | admin+sysadmin *(default)* | read | agent.read |

### `visitors` — 10 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `visitors.create_freeze` | POST | `/api/visitors/freeze` | admin, sysadmin, principal, supervisor | write | agent.propose |
| `visitors.create_id_check_in` | POST | `/api/visitors/[id]/check-in` | admin+sysadmin *(default)* | write | agent.propose |
| `visitors.create_id_check_out` | POST | `/api/visitors/[id]/check-out` | admin+sysadmin *(default)* | write | agent.propose |
| `visitors.create_me_check_in` | POST | `/api/visitors/me/check-in` | visitor | write | agent.propose |
| `visitors.create_me_check_out` | POST | `/api/visitors/me/check-out` | visitor | write | agent.propose |
| `visitors.create_visitors` | POST | `/api/visitors` | operator, admin, sysadmin | write | agent.propose |
| `visitors.get_id` | GET | `/api/visitors/[id]` | admin+sysadmin *(default)* | read | agent.read |
| `visitors.get_mine` | GET | `/api/visitors/mine` | visitor, operator, admin, sysadmin | read | agent.read |
| `visitors.get_visitors` | GET | `/api/visitors` | operator, admin, sysadmin, visitor | read | agent.read |
| `visitors.replace_visitors` | PUT | `/api/visitors` | operator, admin, sysadmin | write | agent.write |

### `voice` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `voice.create_interpret` | POST | `/api/voice/interpret` | admin, sysadmin, operator, supervisor | write | agent.propose |

### `vp` — 7 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `vp.create_bridge` | POST | `/api/vp/bridge` | vice_principal, admin, sysadmin | write | agent.propose |
| `vp.get_academics` | GET | `/api/vp/academics` | vice_principal, principal, admin, sysadmin | read | agent.read |
| `vp.get_bridge` | GET | `/api/vp/bridge` | ...BRIDGE_ROLES | read | agent.read |
| `vp.get_dashboard` | GET | `/api/vp/dashboard` | vice_principal, principal, admin, sysadmin | read | agent.read |
| `vp.get_history` | GET | `/api/vp/history` | vice_principal, principal, admin, sysadmin | read | agent.read |
| `vp.get_hostel_summary` | GET | `/api/vp/hostel-summary` | vice_principal, principal, admin, sysadmin | read | agent.read |
| `vp.get_retention` | GET | `/api/vp/retention` | vice_principal, principal, admin, sysadmin | sensitive_read | agent.read |

### `warden` — 2 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `warden.create_leaves` | POST | `/api/warden/leaves` | admin, sysadmin, deputy_warden, hostel_manager | write | agent.propose |
| `warden.get_leaves` | GET | `/api/warden/leaves` | admin, sysadmin, deputy_warden, hostel_manager, caretaker | read | agent.read |

### `workers` — 12 tools

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `workers.create_assignments` | POST | `/api/workers/assignments` | admin, principal, hostel_manager, supervisor, sysadmin | write | agent.propose |
| `workers.create_attendance` | POST | `/api/workers/attendance` | worker, supervisor, hostel_manager, principal, admin, sysadmin | write | agent.propose |
| `workers.create_types` | POST | `/api/workers/types` | admin, principal, hostel_manager, supervisor, sysadmin | write | agent.propose |
| `workers.delete_attendance` | DELETE | `/api/workers/attendance` | worker | write | agent.write |
| `workers.get_assignments` | GET | `/api/workers/assignments` | worker, supervisor, hostel_manager, principal, admin, sysadmin | read | agent.read |
| `workers.get_attendance` | GET | `/api/workers/attendance` | worker, supervisor, hostel_manager, principal, admin, sysadmin | read | agent.read |
| `workers.get_my_shift` | GET | `/api/workers/my-shift` | admin, sysadmin, worker, supervisor | read | agent.read |
| `workers.get_my_work` | GET | `/api/workers/my-work` | admin, sysadmin, worker, supervisor | read | agent.read |
| `workers.get_my_work_orders` | GET | `/api/workers/my-work-orders` | admin, sysadmin, worker, supervisor | read | agent.read |
| `workers.get_personal_history` | GET | `/api/workers/personal-history` | admin, sysadmin, worker, supervisor | read | agent.read |
| `workers.get_shifts` | GET | `/api/workers/shifts` | admin, sysadmin, caretaker, supervisor | read | agent.read |
| `workers.get_types` | GET | `/api/workers/types` | worker, supervisor, hostel_manager, principal, admin, sysadmin | read | agent.read |

### `ws` — 1 tool

| Tool | Method | Route | Role gate | Risk | Capability |
|---|---|---|---|---|---|
| `ws.get_ws` | GET | `/api/ws` | **NONE** 🔴 | read | agent.read |

---

## Excluded plumbing (not agent tools)

These routes are auth/session/webhook/stream surfaces — excluded from the agent tool surface by design:

- `GET /api/admin/alerts/stream` (src/app/api/admin/alerts/stream/route.ts)
- `GET /api/admin/cejos/health/overview` (src/app/api/admin/cejos/health/overview/route.ts)
- `GET /api/admin/classes/lifecycle/metrics` (src/app/api/admin/classes/lifecycle/metrics/route.ts)
- `GET /api/admin/events/[id]` (src/app/api/admin/events/[id]/route.ts)
- `PATCH /api/admin/events/[id]` (src/app/api/admin/events/[id]/route.ts)
- `DELETE /api/admin/events/[id]` (src/app/api/admin/events/[id]/route.ts)
- `GET /api/admin/events/ics` (src/app/api/admin/events/ics/route.ts)
- `POST /api/admin/events/import` (src/app/api/admin/events/import/route.ts)
- `GET /api/admin/events` (src/app/api/admin/events/route.ts)
- `POST /api/admin/events` (src/app/api/admin/events/route.ts)
- `GET /api/admin/gates/[id]/metrics` (src/app/api/admin/gates/[id]/metrics/route.ts)
- `GET /api/admin/health/full` (src/app/api/admin/health/full/route.ts)
- `GET /api/admin/health/overview` (src/app/api/admin/health/overview/route.ts)
- `GET /api/admin/health` (src/app/api/admin/health/route.ts)
- `POST /api/admin/health` (src/app/api/admin/health/route.ts)
- `GET /api/admin/lockdown/stream` (src/app/api/admin/lockdown/stream/route.ts)
- `GET /api/admin/platform/webhooks/overview` (src/app/api/admin/platform/webhooks/overview/route.ts)
- `DELETE /api/admin/sessions/[id]` (src/app/api/admin/sessions/[id]/route.ts)
- `GET /api/admin/sessions/geo` (src/app/api/admin/sessions/geo/route.ts)
- `GET /api/admin/sessions/locations` (src/app/api/admin/sessions/locations/route.ts)
- `POST /api/admin/sessions/revoke-all` (src/app/api/admin/sessions/revoke-all/route.ts)
- `GET /api/admin/sessions` (src/app/api/admin/sessions/route.ts)
- `GET /api/admin/support/metrics` (src/app/api/admin/support/metrics/route.ts)
- `GET /api/admin/webhooks` (src/app/api/admin/webhooks/route.ts)
- `POST /api/admin/webhooks` (src/app/api/admin/webhooks/route.ts)
- `PATCH /api/admin/webhooks` (src/app/api/admin/webhooks/route.ts)
- `DELETE /api/admin/webhooks` (src/app/api/admin/webhooks/route.ts)
- `POST /api/analytics/webhooks/retrain` (src/app/api/analytics/webhooks/retrain/route.ts)
- `GET /api/analytics/webhooks` (src/app/api/analytics/webhooks/route.ts)
- `POST /api/auth/_drill/token-short` (src/app/api/auth/_drill/token-short/route.ts)
- `POST /api/auth/approval-password/rotate` (src/app/api/auth/approval-password/rotate/route.ts)
- `POST /api/auth/approval-password/set` (src/app/api/auth/approval-password/set/route.ts)
- `GET /api/auth/bootstrap` (src/app/api/auth/bootstrap/route.ts)
- `POST /api/auth/bootstrap` (src/app/api/auth/bootstrap/route.ts)
- `POST /api/auth/change-password` (src/app/api/auth/change-password/route.ts)
- `POST /api/auth/heartbeat` (src/app/api/auth/heartbeat/route.ts)
- `POST /api/auth/lock` (src/app/api/auth/lock/route.ts)
- `POST /api/auth/login` (src/app/api/auth/login/route.ts)
- `POST /api/auth/logout` (src/app/api/auth/logout/route.ts)
- `POST /api/auth/logout-all` (src/app/api/auth/logout-all/route.ts)
- `POST /api/auth/passkeys/authenticate/options` (src/app/api/auth/passkeys/authenticate/options/route.ts)
- `POST /api/auth/passkeys/authenticate/verify` (src/app/api/auth/passkeys/authenticate/verify/route.ts)
- `POST /api/auth/passkeys/register/options` (src/app/api/auth/passkeys/register/options/route.ts)
- `POST /api/auth/passkeys/register/verify` (src/app/api/auth/passkeys/register/verify/route.ts)
- `POST /api/auth/refresh` (src/app/api/auth/refresh/route.ts)
- `POST /api/auth/reset-password` (src/app/api/auth/reset-password/route.ts)
- `GET /api/auth/session` (src/app/api/auth/session/route.ts)
- `GET /api/auth/sso` (src/app/api/auth/sso/route.ts)
- `POST /api/auth/step-up` (src/app/api/auth/step-up/route.ts)
- `GET /api/bot/session/current` (src/app/api/bot/session/current/route.ts)
- `GET /api/bot/stream` (src/app/api/bot/stream/route.ts)
- `POST /api/campus/events/[id]/attend` (src/app/api/campus/events/[id]/attend/route.ts)
- `POST /api/campus/events/[id]/feedback` (src/app/api/campus/events/[id]/feedback/route.ts)
- `POST /api/campus/events/[id]/register` (src/app/api/campus/events/[id]/register/route.ts)
- `GET /api/campus/events/[id]` (src/app/api/campus/events/[id]/route.ts)
- `GET /api/campus/events/me/registrations` (src/app/api/campus/events/me/registrations/route.ts)
- `GET /api/campus/events` (src/app/api/campus/events/route.ts)
- `GET /api/chat/groups/[groupId]/stream` (src/app/api/chat/groups/[groupId]/stream/route.ts)
- `GET /api/class-requests/[id]/metrics` (src/app/api/class-requests/[id]/metrics/route.ts)
- `GET /api/complaints/config/health` (src/app/api/complaints/config/health/route.ts)
- `GET /api/complaints/metrics/daily` (src/app/api/complaints/metrics/daily/route.ts)
- `GET /api/complaints/metrics/roles` (src/app/api/complaints/metrics/roles/route.ts)
- `GET /api/conduct/events` (src/app/api/conduct/events/route.ts)
- `POST /api/conduct/events` (src/app/api/conduct/events/route.ts)
- `GET /api/faculty/attendance/session` (src/app/api/faculty/attendance/session/route.ts)
- `POST /api/faculty/attendance/session` (src/app/api/faculty/attendance/session/route.ts)
- `GET /api/gate/events` (src/app/api/gate/events/route.ts)
- `POST /api/gate/events` (src/app/api/gate/events/route.ts)
- `GET /api/gate/stream` (src/app/api/gate/stream/route.ts)
- `GET /api/health/ecosystem` (src/app/api/health/ecosystem/route.ts)
- `GET /api/health/public` (src/app/api/health/public/route.ts)
- `GET /api/health` (src/app/api/health/route.ts)
- `GET /api/integrations/lms/status` (src/app/api/integrations/lms/status/route.ts)
- `GET /api/me/health` (src/app/api/me/health/route.ts)
- `POST /api/me/sessions/[id]/revoke` (src/app/api/me/sessions/[id]/revoke/route.ts)
- `POST /api/me/sessions/revoke-others` (src/app/api/me/sessions/revoke-others/route.ts)
- `GET /api/me/sessions` (src/app/api/me/sessions/route.ts)
- `POST /api/mess/events/[id]/token/[tokenId]/regenerate-code` (src/app/api/mess/events/[id]/token/[tokenId]/regenerate-code/route.ts)
- `POST /api/mess/events/[id]/token/[tokenId]/unlock` (src/app/api/mess/events/[id]/token/[tokenId]/unlock/route.ts)
- `GET /api/mess/events/[id]/tokens` (src/app/api/mess/events/[id]/tokens/route.ts)
- `POST /api/mess/register` (src/app/api/mess/register/route.ts)
- `GET /api/metrics` (src/app/api/metrics/route.ts)
- `POST /api/mobile/login` (src/app/api/mobile/login/route.ts)
- `GET /api/notifications/stream` (src/app/api/notifications/stream/route.ts)
- `GET /api/occupancy/stream` (src/app/api/occupancy/stream/route.ts)
- `GET /api/onboarding/status` (src/app/api/onboarding/status/route.ts)
- `GET /api/passes/[passId]/status` (src/app/api/passes/[passId]/status/route.ts)
- `GET /api/role-assessments/status` (src/app/api/role-assessments/status/route.ts)
- `GET /api/sessions/[id]/messages` (src/app/api/sessions/[id]/messages/route.ts)
- `DELETE /api/sessions/[id]/messages` (src/app/api/sessions/[id]/messages/route.ts)
- `GET /api/sessions` (src/app/api/sessions/route.ts)
- `POST /api/sessions` (src/app/api/sessions/route.ts)
- `GET /api/staff/register` (src/app/api/staff/register/route.ts)
- `GET /api/status` (src/app/api/status/route.ts)
- `GET /api/students/register` (src/app/api/students/register/route.ts)
- `GET /api/supervisor/gates/events` (src/app/api/supervisor/gates/events/route.ts)
- `GET /api/sysadmin/grafana/health` (src/app/api/sysadmin/grafana/health/route.ts)
- `GET /api/tpo/audit/events` (src/app/api/tpo/audit/events/route.ts)
- `GET /api/v1/identity/audit/events/[id]` (src/app/api/v1/identity/audit/events/[id]/route.ts)
- `GET /api/v1/identity/audit/events` (src/app/api/v1/identity/audit/events/route.ts)
- `GET /api/v1/identity/auth/config` (src/app/api/v1/identity/auth/config/route.ts)
- `POST /api/v1/identity/auth/identity/match` (src/app/api/v1/identity/auth/identity/match/route.ts)
- `POST /api/v1/identity/auth/login/mock` (src/app/api/v1/identity/auth/login/mock/route.ts)
- `POST /api/v1/identity/auth/logout` (src/app/api/v1/identity/auth/logout/route.ts)
- `GET /api/v1/identity/auth/providers` (src/app/api/v1/identity/auth/providers/route.ts)
- `GET /api/v1/identity/auth/session` (src/app/api/v1/identity/auth/session/route.ts)
- `GET /api/v1/identity/auth/sso/google` (src/app/api/v1/identity/auth/sso/google/route.ts)
- `GET /api/v1/identity/auth/sso/keycloak` (src/app/api/v1/identity/auth/sso/keycloak/route.ts)
- `GET /api/v1/identity/sessions/[id]` (src/app/api/v1/identity/sessions/[id]/route.ts)
- `POST /api/v1/identity/sessions/[id]` (src/app/api/v1/identity/sessions/[id]/route.ts)
- `POST /api/v1/identity/sessions/revoke-all` (src/app/api/v1/identity/sessions/revoke-all/route.ts)
- `GET /api/v1/identity/sessions` (src/app/api/v1/identity/sessions/route.ts)
- `POST /api/v1/identity/users/[id]/sessions/revoke` (src/app/api/v1/identity/users/[id]/sessions/revoke/route.ts)
- `GET /api/v1/identity/users/[id]/sessions` (src/app/api/v1/identity/users/[id]/sessions/route.ts)
- `POST /api/webhooks/alertmanager` (src/app/api/webhooks/alertmanager/route.ts)
- `POST /api/webhooks/sbicollect` (src/app/api/webhooks/sbicollect/route.ts)
- `POST /api/webhooks/sms` (src/app/api/webhooks/sms/route.ts)


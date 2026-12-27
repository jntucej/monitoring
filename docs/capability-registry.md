# CEJOS Curated Capability Registry

**Generated:** 2026-12-27 · **Stage B** of the capability pipeline (endpoint catalog → THIS → role manifests → request manifest)
**Source:** static analysis of `model-runtime/permission-engine.ts`, `src/lib/agent/toolGateway.ts`, `src/lib/agent/tools/*` (`scripts/build-capability-registry.mjs`)
**Evidence:** Discovered (source) — no server/DB. Regenerate: `node scripts/build-capability-registry.mjs --json ... --md ...`

## Governance

- **Default state is `review_required`.** Nothing is `enabled` without human review.
- A capability becomes `enabled` only when: real `AgentToolIdentity` entry + handler exists + permission-engine grants it + human approved.
- This registry **references** existing implementations (toolGateway switch + 48 role dirs). It does NOT duplicate them.
- Endpoint candidates (1642) are design input only; nothing is auto-granted.

## Summary

| Metric | Value |
|---|---|
| Total capabilities | 216 |
| By family | read: 188, draft: 1, prepare: 27 |
| By execution class | read: 188, proposed_write: 28 |
| With toolGateway handler | 216 |
| With role-dir handler | 188 |
| **No handler found** | **0** |
| Role-handler dirs | 39 |
| Permission-engine role sets | 43 |

## Registry (all `review_required` by default)

| Capability | Family | Execution | Risk | Gateway | RoleFn | Capabilities | State |
|---|---|---|---|---|---|---|---|
| `get_pending_items` | read | read | read | ✓ | — | agent.read | review_required |
| `get_unnoted_circulars` | read | read | read | ✓ | — | agent.read | review_required |
| `explain_workflow_status` | read | read | read | ✓ | — | agent.read | review_required |
| `draft_action` | draft | proposed_write | write | ✓ | — | agent.propose | review_required |
| `get_faculty_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_missions` | read | read | read | ✓ | — | agent.read | review_required |
| `get_pending_actions` | read | read | read | ✓ | — | agent.read | review_required |
| `get_scheduled_sessions` | read | read | read | ✓ | — | agent.read | review_required |
| `get_change_set` | read | read | read | ✓ | — | agent.read | review_required |
| `get_faculty_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_assignments` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_timetable` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_roster` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_faculty` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_contents` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_schedule` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_pulse` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_students` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_classes` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_approvals` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_academic_status` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_attendance_corrections` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_exam_reviews` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_flexible_classes` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_oie_bridge` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hod_responsibilities` | read | read | read | ✓ | — | agent.read | review_required |
| `get_faculty_attendance` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_marks` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_mentees` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_class_session_status` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_study_materials` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_circulars` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_announcements` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_support_tickets` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_ai_missions` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_student_academic_history` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_attendance_disputes` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_internal_exam_proposals` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_assignment_grading_progress` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_mentee_pending_actions` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_class_reviews` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_campus_feed` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_calendar_events` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_subject_details` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_faculty_permission_tickets` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `prepare_attendance` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_marks` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `get_staff_context` | read | read | read | ✓ | — | agent.read | review_required |
| `get_staff_responsibility_summary` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `prepare_staff_attendance` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_duty_action` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_request` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_request_action` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_circular_ack` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_circular_noted` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_profile_update` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_notification_read` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_meal_review` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_interest_poll_vote` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_menu_item_interest` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_support_ticket` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_support_comment` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_announcement_dismissal` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_campus_assistant` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `prepare_staff_role_request` | prepare | proposed_write | write | ✓ | — | agent.propose | review_required |
| `get_student_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_academics` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_attendance` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_timetable` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_exams` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_fees` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_hostel` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_mess` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_complaints` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_safety` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_notifications` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_services` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_briefing` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_achievements` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_circulars` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_activity` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_student_calendar` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_operator_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_operator_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_operator_scans` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_operator_stats` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_operator_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_supervisor_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_supervisor_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_supervisor_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_supervisor_escalations` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_supervisor_team` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_sysadmin_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_sysadmin_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_sysadmin_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_sysadmin_audit` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_dean_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_dean_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_dean_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_guardian_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_guardian_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_guardian_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_parent_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_parent_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_parent_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_learner_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_learner_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_learner_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_visitor_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_visitor_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_visitor_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_caretaker_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_caretaker_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_caretaker_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_deputy_warden_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_deputy_warden_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_deputy_warden_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hostel_manager_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hostel_manager_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hostel_manager_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_chief_warden_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_chief_warden_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_chief_warden_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_exam_branch_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_exam_branch_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_exam_branch_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_exam_superintendent_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_exam_superintendent_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_exam_superintendent_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_controller_examinations_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_controller_examinations_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_controller_examinations_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_academic_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_academic_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_academic_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_results_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_results_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_results_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_automation_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_automation_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_addl_controller_automation_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_mess_incharge_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_mess_incharge_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_mess_incharge_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_emo_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_emo_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_emo_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_oie_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_oie_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_oie_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_council_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_council_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_council_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_senate_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_senate_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_senate_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_board_of_studies_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_board_of_studies_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_board_of_studies_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_curricular_advisory_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_curricular_advisory_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_curricular_advisory_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_iqac_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_iqac_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_iqac_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_academic_audit_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_academic_audit_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_academic_audit_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_anti_ragging_committee_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_anti_ragging_committee_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_anti_ragging_committee_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_grievance_committee_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_grievance_committee_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_grievance_committee_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_timetable_committee_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_timetable_committee_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_timetable_committee_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_estate_committee_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_estate_committee_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_estate_committee_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hostel_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hostel_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_hostel_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_worker_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_worker_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_worker_pending` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_pending_approvals` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_escalations` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_delegations` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_governance` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_emergency_status` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_principal_academic_status` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `prepare_principal_circular_decision` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `prepare_principal_policy_publication` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `prepare_principal_escalation_response` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `prepare_principal_delegation` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `prepare_principal_lockdown` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `get_vp_context` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_dashboard` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_academics` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_pending_approvals` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_bridge` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_exam_access` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_class_issues` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_hostel_summary` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `get_vp_history` | read | read | read | ✓ | ✓ | agent.read | review_required |
| `prepare_vp_escalation` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `prepare_vp_circular_decision` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `prepare_vp_deadline_change` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |
| `prepare_vp_exam_access_decision` | prepare | proposed_write | write | ✓ | ✓ | agent.propose | review_required |

## Capabilities with NO handler (verify before enabling)

None — every capability maps to a gateway case or a role-dir export.

## Permission-engine role sets (grant candidates)

- **AGENT_READ_ROLES**: student, faculty, staff, hod, deputy_warden, hostel_manager, oie, exam_branch, exam_superintendent, vice_principal, principal, admin, sysadmin, operator, supervisor, caretaker, emo, mess_incharge, dean, chief_warden, controller_examinations, addl_controller_academic, addl_controller_results, addl_controller_automation, guardian, parent, learner, visitor, council, senate, board_of_studies, curricular_advisory, iqac, academic_audit, anti_ragging_committee, grievance_committee, timetable_committee, estate_committee, hostel, worker
- **AGENT_DRAFT_ROLES**: faculty, staff, hod, deputy_warden, hostel_manager, oie, exam_branch, exam_superintendent, vice_principal, principal, admin, sysadmin, operator, supervisor, dean, chief_warden, controller_examinations
- **STUDENT_READ_ROLES**: student
- **FACULTY_READ_ROLES**: faculty, hod, dean, vice_principal, principal, admin, sysadmin, controller_examinations, addl_controller_academic, addl_controller_results
- **STAFF_READ_ROLES**: staff, admin, sysadmin
- **HOD_READ_ROLES**: hod, admin, sysadmin, principal, vice_principal, dean
- **PRINCIPAL_READ_ROLES**: principal, admin, sysadmin
- **PRINCIPAL_PREPARE_ROLES**: principal, admin, sysadmin
- **VP_READ_ROLES**: vice_principal, admin, sysadmin
- **VP_PREPARE_ROLES**: vice_principal, admin, sysadmin
- **OPERATOR_READ_ROLES**: operator, supervisor, admin, sysadmin
- **SUPERVISOR_READ_ROLES**: supervisor, admin, sysadmin
- **SYSADMIN_READ_ROLES**: sysadmin
- **DEAN_READ_ROLES**: dean, admin, sysadmin
- **GUARDIAN_READ_ROLES**: guardian, admin, sysadmin
- **PARENT_READ_ROLES**: parent, admin, sysadmin
- **LEARNER_READ_ROLES**: learner, admin, sysadmin
- **VISITOR_READ_ROLES**: visitor, admin, sysadmin
- **CARETAKER_READ_ROLES**: caretaker, admin, sysadmin
- **DEPUTYWARDEN_READ_ROLES**: deputy_warden, admin, sysadmin
- **HOSTELMANAGER_READ_ROLES**: hostel_manager, admin, sysadmin
- **CHIEFWARDEN_READ_ROLES**: chief_warden, admin, sysadmin
- **EXAMBRANCH_READ_ROLES**: exam_branch, admin, sysadmin
- **EXAMSUPERINTENDENT_READ_ROLES**: exam_superintendent, admin, sysadmin
- **CONTROLLEREXAMINATIONS_READ_ROLES**: controller_examinations, admin, sysadmin
- **ADDLCONTROLLERACADEMIC_READ_ROLES**: addl_controller_academic, admin, sysadmin
- **ADDLCONTROLLERRESULTS_READ_ROLES**: addl_controller_results, admin, sysadmin
- **ADDLCONTROLLERAUTOMATION_READ_ROLES**: addl_controller_automation, admin, sysadmin
- **MESSINCHARGE_READ_ROLES**: mess_incharge, admin, sysadmin
- **EMO_READ_ROLES**: emo, admin, sysadmin
- **OIE_READ_ROLES**: oie, admin, sysadmin
- **COUNCIL_READ_ROLES**: council, admin, sysadmin
- **SENATE_READ_ROLES**: senate, admin, sysadmin
- **BOARDOFSTUDIES_READ_ROLES**: board_of_studies, admin, sysadmin
- **CURRICULARADVISORY_READ_ROLES**: curricular_advisory, admin, sysadmin
- **IQAC_READ_ROLES**: iqac, admin, sysadmin
- **ACADEMICAUDIT_READ_ROLES**: academic_audit, admin, sysadmin
- **ANTIRAGGINGCOMMITTEE_READ_ROLES**: anti_ragging_committee, admin, sysadmin
- **GRIEVANCECOMMITTEE_READ_ROLES**: grievance_committee, admin, sysadmin
- **TIMETABLECOMMITTEE_READ_ROLES**: timetable_committee, admin, sysadmin
- **ESTATECOMMITTEE_READ_ROLES**: estate_committee, admin, sysadmin
- **HOSTEL_READ_ROLES**: hostel, admin, sysadmin
- **WORKER_READ_ROLES**: worker, admin, sysadmin


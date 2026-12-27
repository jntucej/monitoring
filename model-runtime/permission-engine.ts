// model-runtime/permission-engine.ts
// Deterministic authorization for model tool requests. The LLM only *asks* for a
// tool; it never decides whether the operation is allowed. This engine is code,
// not the model: RBAC -> scope -> tenant -> credential lookup -> audit.
//
// The credential is the ONLY material that reaches the outbound API call, and
// only inside executeTool(). It is never placed in any model prompt and is
// redacted from all logs.

import type { ToolAction } from "./schemas/m1";
import { log } from "./logger";

const logger = log("permission-engine");

export interface PermissionContext {
  tenantId: string;
  userId: string;
  role: string;
  /** Capabilities the caller may exercise, e.g. ["documents.read", "sms.send"]. */
  capabilities: string[];
}

export interface CredentialRecord {
  tenantId: string;
  userId: string;
  provider: string;       // which customer API this credential belongs to
  secret: string;         // the API key / access token — NEVER leaves this layer
}

export type CredentialLookup = (
  tenantId: string,
  userId: string,
  provider: string,
) => Promise<CredentialRecord | null>;

export interface ToolAuthorization {
  tool: string;
  /** Capabilities required to run the tool. */
  requiredCapabilities: string[];
  /** Optional provider the customer credential must belong to. */
  provider?: string;
}

export const ToolAuthorizations: Record<string, ToolAuthorization> = {
  get_documents: { tool: "get_documents", requiredCapabilities: ["documents.read"], provider: "document_store" },
  search_documents: { tool: "search_documents", requiredCapabilities: ["documents.read"], provider: "document_store" },
  send_sms: { tool: "send_sms", requiredCapabilities: ["sms.send"], provider: "sms_gateway" },
  get_pending_items: { tool: "get_pending_items", requiredCapabilities: ["agent.read"] },
  get_unnoted_circulars: { tool: "get_unnoted_circulars", requiredCapabilities: ["agent.read"] },
  explain_workflow_status: { tool: "explain_workflow_status", requiredCapabilities: ["agent.read"] },
  draft_action: { tool: "draft_action", requiredCapabilities: ["agent.propose"] },
  get_faculty_context: { tool: "get_faculty_context", requiredCapabilities: ["agent.read"] },
  get_faculty_missions: { tool: "get_faculty_missions", requiredCapabilities: ["agent.read"] },
  get_pending_actions: { tool: "get_pending_actions", requiredCapabilities: ["agent.read"] },
  get_scheduled_sessions: { tool: "get_scheduled_sessions", requiredCapabilities: ["agent.read"] },
  get_change_set: { tool: "get_change_set", requiredCapabilities: ["agent.read"] },
  prepare_attendance: { tool: "prepare_attendance", requiredCapabilities: ["agent.propose"] },
  prepare_marks: { tool: "prepare_marks", requiredCapabilities: ["agent.propose"] },
  // ── Faculty Role Intelligence (READ-ONLY) ────────────────────────────────
  get_faculty_dashboard: { tool: "get_faculty_dashboard", requiredCapabilities: ["agent.read"] },
  get_faculty_assignments: { tool: "get_faculty_assignments", requiredCapabilities: ["agent.read"] },
  get_faculty_timetable: { tool: "get_faculty_timetable", requiredCapabilities: ["agent.read"] },
  get_faculty_roster: { tool: "get_faculty_roster", requiredCapabilities: ["agent.read"] },
  get_faculty_attendance: { tool: "get_faculty_attendance", requiredCapabilities: ["agent.read"] },
  get_faculty_marks: { tool: "get_faculty_marks", requiredCapabilities: ["agent.read"] },
  get_faculty_mentees: { tool: "get_faculty_mentees", requiredCapabilities: ["agent.read"] },
  get_faculty_class_session_status: { tool: "get_faculty_class_session_status", requiredCapabilities: ["agent.read"] },
  get_faculty_study_materials: { tool: "get_faculty_study_materials", requiredCapabilities: ["agent.read"] },
  get_faculty_circulars: { tool: "get_faculty_circulars", requiredCapabilities: ["agent.read"] },
  get_faculty_announcements: { tool: "get_faculty_announcements", requiredCapabilities: ["agent.read"] },
  get_faculty_support_tickets: { tool: "get_faculty_support_tickets", requiredCapabilities: ["agent.read"] },
  get_faculty_ai_missions: { tool: "get_faculty_ai_missions", requiredCapabilities: ["agent.read"] },
  get_faculty_student_academic_history: { tool: "get_faculty_student_academic_history", requiredCapabilities: ["agent.read"] },
  get_faculty_attendance_disputes: { tool: "get_faculty_attendance_disputes", requiredCapabilities: ["agent.read"] },
  get_faculty_internal_exam_proposals: { tool: "get_faculty_internal_exam_proposals", requiredCapabilities: ["agent.read"] },
  get_faculty_assignment_grading_progress: { tool: "get_faculty_assignment_grading_progress", requiredCapabilities: ["agent.read"] },
  get_faculty_mentee_pending_actions: { tool: "get_faculty_mentee_pending_actions", requiredCapabilities: ["agent.read"] },
  get_faculty_class_reviews: { tool: "get_faculty_class_reviews", requiredCapabilities: ["agent.read"] },
  get_faculty_campus_feed: { tool: "get_faculty_campus_feed", requiredCapabilities: ["agent.read"] },
  get_faculty_calendar_events: { tool: "get_faculty_calendar_events", requiredCapabilities: ["agent.read"] },
  get_faculty_subject_details: { tool: "get_faculty_subject_details", requiredCapabilities: ["agent.read"] },
  get_faculty_permission_tickets: { tool: "get_faculty_permission_tickets", requiredCapabilities: ["agent.read"] },
  // ── HOD Role Intelligence (READ-ONLY) ───────────────────────────────────
  get_hod_context: { tool: "get_hod_context", requiredCapabilities: ["agent.read"] },
  get_hod_dashboard: { tool: "get_hod_dashboard", requiredCapabilities: ["agent.read"] },
  get_hod_faculty: { tool: "get_hod_faculty", requiredCapabilities: ["agent.read"] },
  get_hod_contents: { tool: "get_hod_contents", requiredCapabilities: ["agent.read"] },
  get_hod_schedule: { tool: "get_hod_schedule", requiredCapabilities: ["agent.read"] },
  get_hod_pulse: { tool: "get_hod_pulse", requiredCapabilities: ["agent.read"] },
  get_hod_students: { tool: "get_hod_students", requiredCapabilities: ["agent.read"] },
  get_hod_classes: { tool: "get_hod_classes", requiredCapabilities: ["agent.read"] },
  get_hod_approvals: { tool: "get_hod_approvals", requiredCapabilities: ["agent.read"] },
  get_hod_academic_status: { tool: "get_hod_academic_status", requiredCapabilities: ["agent.read"] },
  get_hod_attendance_corrections: { tool: "get_hod_attendance_corrections", requiredCapabilities: ["agent.read"] },
  get_hod_exam_reviews: { tool: "get_hod_exam_reviews", requiredCapabilities: ["agent.read"] },
  get_hod_flexible_classes: { tool: "get_hod_flexible_classes", requiredCapabilities: ["agent.read"] },
  get_hod_oie_bridge: { tool: "get_hod_oie_bridge", requiredCapabilities: ["agent.read"] },
  get_hod_responsibilities: { tool: "get_hod_responsibilities", requiredCapabilities: ["agent.read"] },
  get_staff_context: { tool: "get_staff_context", requiredCapabilities: ["agent.read"] },
  get_staff_responsibility_summary: { tool: "get_staff_responsibility_summary", requiredCapabilities: ["agent.read"] },
  prepare_staff_attendance: { tool: "prepare_staff_attendance", requiredCapabilities: ["agent.propose"] },
  prepare_staff_duty_action: { tool: "prepare_staff_duty_action", requiredCapabilities: ["agent.propose"] },
  prepare_staff_request: { tool: "prepare_staff_request", requiredCapabilities: ["agent.propose"] },
  prepare_staff_request_action: { tool: "prepare_staff_request_action", requiredCapabilities: ["agent.propose"] },
  prepare_staff_circular_ack: { tool: "prepare_staff_circular_ack", requiredCapabilities: ["agent.propose"] },
  prepare_staff_circular_noted: { tool: "prepare_staff_circular_noted", requiredCapabilities: ["agent.propose"] },
  prepare_staff_profile_update: { tool: "prepare_staff_profile_update", requiredCapabilities: ["agent.propose"] },
  prepare_staff_notification_read: { tool: "prepare_staff_notification_read", requiredCapabilities: ["agent.propose"] },
  prepare_staff_meal_review: { tool: "prepare_staff_meal_review", requiredCapabilities: ["agent.propose"] },
  prepare_staff_interest_poll_vote: { tool: "prepare_staff_interest_poll_vote", requiredCapabilities: ["agent.propose"] },
  prepare_staff_menu_item_interest: { tool: "prepare_staff_menu_item_interest", requiredCapabilities: ["agent.propose"] },
  prepare_staff_support_ticket: { tool: "prepare_staff_support_ticket", requiredCapabilities: ["agent.propose"] },
  prepare_staff_support_comment: { tool: "prepare_staff_support_comment", requiredCapabilities: ["agent.propose"] },
  prepare_staff_announcement_dismissal: { tool: "prepare_staff_announcement_dismissal", requiredCapabilities: ["agent.propose"] },
  prepare_staff_campus_assistant: { tool: "prepare_staff_campus_assistant", requiredCapabilities: ["agent.propose"] },
  prepare_staff_role_request: { tool: "prepare_staff_role_request", requiredCapabilities: ["agent.propose"] },
  // ── Student Role Intelligence (READ-ONLY) ────────────────────────────────
  // Every student tool is agent.read only. There is deliberately NO
  // student.propose / student.write capability in this phase: the Student
  // agent is a self-scoped institutional intelligence interface, not a write
  // surface. Adding a student write tool requires a new capability class and
  // a reviewed authorization decision, not just a union extension.
  get_student_context: { tool: "get_student_context", requiredCapabilities: ["agent.read"] },
  get_student_dashboard: { tool: "get_student_dashboard", requiredCapabilities: ["agent.read"] },
  get_student_academics: { tool: "get_student_academics", requiredCapabilities: ["agent.read"] },
  get_student_attendance: { tool: "get_student_attendance", requiredCapabilities: ["agent.read"] },
  get_student_timetable: { tool: "get_student_timetable", requiredCapabilities: ["agent.read"] },
  get_student_exams: { tool: "get_student_exams", requiredCapabilities: ["agent.read"] },
  get_student_fees: { tool: "get_student_fees", requiredCapabilities: ["agent.read"] },
  get_student_hostel: { tool: "get_student_hostel", requiredCapabilities: ["agent.read"] },
  get_student_mess: { tool: "get_student_mess", requiredCapabilities: ["agent.read"] },
  get_student_complaints: { tool: "get_student_complaints", requiredCapabilities: ["agent.read"] },
  get_student_safety: { tool: "get_student_safety", requiredCapabilities: ["agent.read"] },
  get_student_notifications: { tool: "get_student_notifications", requiredCapabilities: ["agent.read"] },
  get_student_services: { tool: "get_student_services", requiredCapabilities: ["agent.read"] },
  get_student_pending: { tool: "get_student_pending", requiredCapabilities: ["agent.read"] },
  get_student_briefing: { tool: "get_student_briefing", requiredCapabilities: ["agent.read"] },
  get_student_achievements: { tool: "get_student_achievements", requiredCapabilities: ["agent.read"] },
  get_student_circulars: { tool: "get_student_circulars", requiredCapabilities: ["agent.read"] },
  get_student_activity: { tool: "get_student_activity", requiredCapabilities: ["agent.read"] },
  get_student_calendar: { tool: "get_student_calendar", requiredCapabilities: ["agent.read"] },
  // ── Operator Role Intelligence (READ-ONLY) ──────────────────────────────
  get_operator_context: { tool: "get_operator_context", requiredCapabilities: ["agent.read"] },
  get_operator_dashboard: { tool: "get_operator_dashboard", requiredCapabilities: ["agent.read"] },
  get_operator_scans: { tool: "get_operator_scans", requiredCapabilities: ["agent.read"] },
  get_operator_stats: { tool: "get_operator_stats", requiredCapabilities: ["agent.read"] },
  get_operator_pending: { tool: "get_operator_pending", requiredCapabilities: ["agent.read"] },
  // ── Supervisor Role Intelligence (READ-ONLY) ────────────────────────────
  get_supervisor_context: { tool: "get_supervisor_context", requiredCapabilities: ["agent.read"] },
  get_supervisor_dashboard: { tool: "get_supervisor_dashboard", requiredCapabilities: ["agent.read"] },
  get_supervisor_pending: { tool: "get_supervisor_pending", requiredCapabilities: ["agent.read"] },
  get_supervisor_escalations: { tool: "get_supervisor_escalations", requiredCapabilities: ["agent.read"] },
  get_supervisor_team: { tool: "get_supervisor_team", requiredCapabilities: ["agent.read"] },
  // ── Sysadmin Role Intelligence (READ-ONLY) ──────────────────────────────
  get_sysadmin_context: { tool: "get_sysadmin_context", requiredCapabilities: ["agent.read"] },
  get_sysadmin_dashboard: { tool: "get_sysadmin_dashboard", requiredCapabilities: ["agent.read"] },
  get_sysadmin_pending: { tool: "get_sysadmin_pending", requiredCapabilities: ["agent.read"] },
  get_sysadmin_audit: { tool: "get_sysadmin_audit", requiredCapabilities: ["agent.read"] },
  get_dean_context: { tool: "get_dean_context", requiredCapabilities: ["agent.read"] },
  get_dean_dashboard: { tool: "get_dean_dashboard", requiredCapabilities: ["agent.read"] },
  get_dean_pending: { tool: "get_dean_pending", requiredCapabilities: ["agent.read"] },
  get_guardian_context: { tool: "get_guardian_context", requiredCapabilities: ["agent.read"] },
  get_guardian_dashboard: { tool: "get_guardian_dashboard", requiredCapabilities: ["agent.read"] },
  get_guardian_pending: { tool: "get_guardian_pending", requiredCapabilities: ["agent.read"] },
  get_parent_context: { tool: "get_parent_context", requiredCapabilities: ["agent.read"] },
  get_parent_dashboard: { tool: "get_parent_dashboard", requiredCapabilities: ["agent.read"] },
  get_parent_pending: { tool: "get_parent_pending", requiredCapabilities: ["agent.read"] },
  get_learner_context: { tool: "get_learner_context", requiredCapabilities: ["agent.read"] },
  get_learner_dashboard: { tool: "get_learner_dashboard", requiredCapabilities: ["agent.read"] },
  get_learner_pending: { tool: "get_learner_pending", requiredCapabilities: ["agent.read"] },
  get_visitor_context: { tool: "get_visitor_context", requiredCapabilities: ["agent.read"] },
  get_visitor_dashboard: { tool: "get_visitor_dashboard", requiredCapabilities: ["agent.read"] },
  get_visitor_pending: { tool: "get_visitor_pending", requiredCapabilities: ["agent.read"] },
  get_caretaker_context: { tool: "get_caretaker_context", requiredCapabilities: ["agent.read"] },
  get_caretaker_dashboard: { tool: "get_caretaker_dashboard", requiredCapabilities: ["agent.read"] },
  get_caretaker_pending: { tool: "get_caretaker_pending", requiredCapabilities: ["agent.read"] },
  get_deputy_warden_context: { tool: "get_deputy_warden_context", requiredCapabilities: ["agent.read"] },
  get_deputy_warden_dashboard: { tool: "get_deputy_warden_dashboard", requiredCapabilities: ["agent.read"] },
  get_deputy_warden_pending: { tool: "get_deputy_warden_pending", requiredCapabilities: ["agent.read"] },
  get_hostel_manager_context: { tool: "get_hostel_manager_context", requiredCapabilities: ["agent.read"] },
  get_hostel_manager_dashboard: { tool: "get_hostel_manager_dashboard", requiredCapabilities: ["agent.read"] },
  get_hostel_manager_pending: { tool: "get_hostel_manager_pending", requiredCapabilities: ["agent.read"] },
  get_chief_warden_context: { tool: "get_chief_warden_context", requiredCapabilities: ["agent.read"] },
  get_chief_warden_dashboard: { tool: "get_chief_warden_dashboard", requiredCapabilities: ["agent.read"] },
  get_chief_warden_pending: { tool: "get_chief_warden_pending", requiredCapabilities: ["agent.read"] },
  get_exam_branch_context: { tool: "get_exam_branch_context", requiredCapabilities: ["agent.read"] },
  get_exam_branch_dashboard: { tool: "get_exam_branch_dashboard", requiredCapabilities: ["agent.read"] },
  get_exam_branch_pending: { tool: "get_exam_branch_pending", requiredCapabilities: ["agent.read"] },
  get_exam_superintendent_context: { tool: "get_exam_superintendent_context", requiredCapabilities: ["agent.read"] },
  get_exam_superintendent_dashboard: { tool: "get_exam_superintendent_dashboard", requiredCapabilities: ["agent.read"] },
  get_exam_superintendent_pending: { tool: "get_exam_superintendent_pending", requiredCapabilities: ["agent.read"] },
  get_controller_examinations_context: { tool: "get_controller_examinations_context", requiredCapabilities: ["agent.read"] },
  get_controller_examinations_dashboard: { tool: "get_controller_examinations_dashboard", requiredCapabilities: ["agent.read"] },
  get_controller_examinations_pending: { tool: "get_controller_examinations_pending", requiredCapabilities: ["agent.read"] },
  get_addl_controller_academic_context: { tool: "get_addl_controller_academic_context", requiredCapabilities: ["agent.read"] },
  get_addl_controller_academic_dashboard: { tool: "get_addl_controller_academic_dashboard", requiredCapabilities: ["agent.read"] },
  get_addl_controller_academic_pending: { tool: "get_addl_controller_academic_pending", requiredCapabilities: ["agent.read"] },
  get_addl_controller_results_context: { tool: "get_addl_controller_results_context", requiredCapabilities: ["agent.read"] },
  get_addl_controller_results_dashboard: { tool: "get_addl_controller_results_dashboard", requiredCapabilities: ["agent.read"] },
  get_addl_controller_results_pending: { tool: "get_addl_controller_results_pending", requiredCapabilities: ["agent.read"] },
  get_addl_controller_automation_context: { tool: "get_addl_controller_automation_context", requiredCapabilities: ["agent.read"] },
  get_addl_controller_automation_dashboard: { tool: "get_addl_controller_automation_dashboard", requiredCapabilities: ["agent.read"] },
  get_addl_controller_automation_pending: { tool: "get_addl_controller_automation_pending", requiredCapabilities: ["agent.read"] },
  get_mess_incharge_context: { tool: "get_mess_incharge_context", requiredCapabilities: ["agent.read"] },
  get_mess_incharge_dashboard: { tool: "get_mess_incharge_dashboard", requiredCapabilities: ["agent.read"] },
  get_mess_incharge_pending: { tool: "get_mess_incharge_pending", requiredCapabilities: ["agent.read"] },
  get_emo_context: { tool: "get_emo_context", requiredCapabilities: ["agent.read"] },
  get_emo_dashboard: { tool: "get_emo_dashboard", requiredCapabilities: ["agent.read"] },
  get_emo_pending: { tool: "get_emo_pending", requiredCapabilities: ["agent.read"] },
  get_oie_context: { tool: "get_oie_context", requiredCapabilities: ["agent.read"] },
  get_oie_dashboard: { tool: "get_oie_dashboard", requiredCapabilities: ["agent.read"] },
  get_oie_pending: { tool: "get_oie_pending", requiredCapabilities: ["agent.read"] },
  get_council_context: { tool: "get_council_context", requiredCapabilities: ["agent.read"] },
  get_council_dashboard: { tool: "get_council_dashboard", requiredCapabilities: ["agent.read"] },
  get_council_pending: { tool: "get_council_pending", requiredCapabilities: ["agent.read"] },
  get_senate_context: { tool: "get_senate_context", requiredCapabilities: ["agent.read"] },
  get_senate_dashboard: { tool: "get_senate_dashboard", requiredCapabilities: ["agent.read"] },
  get_senate_pending: { tool: "get_senate_pending", requiredCapabilities: ["agent.read"] },
  get_board_of_studies_context: { tool: "get_board_of_studies_context", requiredCapabilities: ["agent.read"] },
  get_board_of_studies_dashboard: { tool: "get_board_of_studies_dashboard", requiredCapabilities: ["agent.read"] },
  get_board_of_studies_pending: { tool: "get_board_of_studies_pending", requiredCapabilities: ["agent.read"] },
  get_curricular_advisory_context: { tool: "get_curricular_advisory_context", requiredCapabilities: ["agent.read"] },
  get_curricular_advisory_dashboard: { tool: "get_curricular_advisory_dashboard", requiredCapabilities: ["agent.read"] },
  get_curricular_advisory_pending: { tool: "get_curricular_advisory_pending", requiredCapabilities: ["agent.read"] },
  get_iqac_context: { tool: "get_iqac_context", requiredCapabilities: ["agent.read"] },
  get_iqac_dashboard: { tool: "get_iqac_dashboard", requiredCapabilities: ["agent.read"] },
  get_iqac_pending: { tool: "get_iqac_pending", requiredCapabilities: ["agent.read"] },
  get_academic_audit_context: { tool: "get_academic_audit_context", requiredCapabilities: ["agent.read"] },
  get_academic_audit_dashboard: { tool: "get_academic_audit_dashboard", requiredCapabilities: ["agent.read"] },
  get_academic_audit_pending: { tool: "get_academic_audit_pending", requiredCapabilities: ["agent.read"] },
  get_anti_ragging_committee_context: { tool: "get_anti_ragging_committee_context", requiredCapabilities: ["agent.read"] },
  get_anti_ragging_committee_dashboard: { tool: "get_anti_ragging_committee_dashboard", requiredCapabilities: ["agent.read"] },
  get_anti_ragging_committee_pending: { tool: "get_anti_ragging_committee_pending", requiredCapabilities: ["agent.read"] },
  get_grievance_committee_context: { tool: "get_grievance_committee_context", requiredCapabilities: ["agent.read"] },
  get_grievance_committee_dashboard: { tool: "get_grievance_committee_dashboard", requiredCapabilities: ["agent.read"] },
  get_grievance_committee_pending: { tool: "get_grievance_committee_pending", requiredCapabilities: ["agent.read"] },
  get_timetable_committee_context: { tool: "get_timetable_committee_context", requiredCapabilities: ["agent.read"] },
  get_timetable_committee_dashboard: { tool: "get_timetable_committee_dashboard", requiredCapabilities: ["agent.read"] },
  get_timetable_committee_pending: { tool: "get_timetable_committee_pending", requiredCapabilities: ["agent.read"] },
  get_estate_committee_context: { tool: "get_estate_committee_context", requiredCapabilities: ["agent.read"] },
  get_estate_committee_dashboard: { tool: "get_estate_committee_dashboard", requiredCapabilities: ["agent.read"] },
  get_estate_committee_pending: { tool: "get_estate_committee_pending", requiredCapabilities: ["agent.read"] },
  get_hostel_context: { tool: "get_hostel_context", requiredCapabilities: ["agent.read"] },
  get_hostel_dashboard: { tool: "get_hostel_dashboard", requiredCapabilities: ["agent.read"] },
  get_hostel_pending: { tool: "get_hostel_pending", requiredCapabilities: ["agent.read"] },
  get_worker_context: { tool: "get_worker_context", requiredCapabilities: ["agent.read"] },
  get_worker_dashboard: { tool: "get_worker_dashboard", requiredCapabilities: ["agent.read"] },
  get_worker_pending: { tool: "get_worker_pending", requiredCapabilities: ["agent.read"] },
  // ── Principal Role Intelligence (institution-scoped reads) ─────────────
  get_principal_context: { tool: "get_principal_context", requiredCapabilities: ["agent.read"] },
  get_principal_dashboard: { tool: "get_principal_dashboard", requiredCapabilities: ["agent.read"] },
  get_principal_pending_approvals: { tool: "get_principal_pending_approvals", requiredCapabilities: ["agent.read"] },
  get_principal_escalations: { tool: "get_principal_escalations", requiredCapabilities: ["agent.read"] },
  get_principal_delegations: { tool: "get_principal_delegations", requiredCapabilities: ["agent.read"] },
  get_principal_governance: { tool: "get_principal_governance", requiredCapabilities: ["agent.read"] },
  get_principal_emergency_status: { tool: "get_principal_emergency_status", requiredCapabilities: ["agent.read"] },
  get_principal_academic_status: { tool: "get_principal_academic_status", requiredCapabilities: ["agent.read"] },
  prepare_principal_circular_decision: { tool: "prepare_principal_circular_decision", requiredCapabilities: ["agent.propose"] },
  prepare_principal_policy_publication: { tool: "prepare_principal_policy_publication", requiredCapabilities: ["agent.propose"] },
  prepare_principal_escalation_response: { tool: "prepare_principal_escalation_response", requiredCapabilities: ["agent.propose"] },
  prepare_principal_delegation: { tool: "prepare_principal_delegation", requiredCapabilities: ["agent.propose"] },
  prepare_principal_lockdown: { tool: "prepare_principal_lockdown", requiredCapabilities: ["agent.propose"] },
  // ── Vice Principal Role Intelligence (deputy-governance reads) ────────
  get_vp_context: { tool: "get_vp_context", requiredCapabilities: ["agent.read"] },
  get_vp_dashboard: { tool: "get_vp_dashboard", requiredCapabilities: ["agent.read"] },
  get_vp_academics: { tool: "get_vp_academics", requiredCapabilities: ["agent.read"] },
  get_vp_pending_approvals: { tool: "get_vp_pending_approvals", requiredCapabilities: ["agent.read"] },
  get_vp_bridge: { tool: "get_vp_bridge", requiredCapabilities: ["agent.read"] },
  get_vp_exam_access: { tool: "get_vp_exam_access", requiredCapabilities: ["agent.read"] },
  get_vp_class_issues: { tool: "get_vp_class_issues", requiredCapabilities: ["agent.read"] },
  get_vp_hostel_summary: { tool: "get_vp_hostel_summary", requiredCapabilities: ["agent.read"] },
  get_vp_history: { tool: "get_vp_history", requiredCapabilities: ["agent.read"] },
  prepare_vp_escalation: { tool: "prepare_vp_escalation", requiredCapabilities: ["agent.propose"] },
  prepare_vp_circular_decision: { tool: "prepare_vp_circular_decision", requiredCapabilities: ["agent.propose"] },
  prepare_vp_deadline_change: { tool: "prepare_vp_deadline_change", requiredCapabilities: ["agent.propose"] },
  prepare_vp_exam_access_decision: { tool: "prepare_vp_exam_access_decision", requiredCapabilities: ["agent.propose"] },
};

export const AGENT_READ_ROLES = new Set([
  "student", "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "caretaker", "emo",
  "mess_incharge", "dean", "chief_warden", "controller_examinations",
  "addl_controller_academic", "addl_controller_results", "addl_controller_automation",
  "guardian", "parent", "learner", "visitor", "council", "senate",
  "board_of_studies", "curricular_advisory", "iqac", "academic_audit",
  "anti_ragging_committee", "grievance_committee", "timetable_committee",
  "estate_committee", "hostel", "worker",
]);

export const AGENT_DRAFT_ROLES = new Set([
  "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "dean", "chief_warden",
  "controller_examinations",
]);

/**
 * Generic campus-wide read tools that are intentionally NOT role-specific.
 * They return data every authenticated read role may see (pending items,
 * unnoted circulars, workflow status), so they ride the broad AGENT_READ_ROLES
 * gate. Listed explicitly so the fail-closed unknown-name return in
 * canInvokeAgentTool cannot deny them, and so fabricated names still fail
 * closed. Kept in sync with ToolAuthorizations (agent.read entries that are
 * not in any *_READ_TOOLS family list).
 */
export const GENERIC_READ_TOOLS = [
  "get_pending_items",
  "get_unnoted_circulars",
  "explain_workflow_status",
] as const;

/** Roles permitted to invoke Student Role Intelligence read tools. This is a
 * strict subset of AGENT_READ_ROLES on purpose: the student tools resolve a
 * self-scoped student context and are meaningless for other roles, so the
 * gateway fails closed for anyone who is not a student. Admin/sysadmin can
 * still read student data through the dedicated student APIs, not through the
 * conversational agent surface. */
export const STUDENT_READ_ROLES = new Set(["student"]);

/** Every Student Role Intelligence tool. All are read-only (`agent.read`);
 * none appear in AGENT_DRAFT_ROLES gating and none carry a `prepare_` prefix,
 * so canInvokeAgentTool() classifies them as reads. */
export const STUDENT_READ_TOOLS = [
  "get_student_context",
  "get_student_dashboard",
  "get_student_academics",
  "get_student_attendance",
  "get_student_timetable",
  "get_student_exams",
  "get_student_fees",
  "get_student_hostel",
  "get_student_mess",
  "get_student_complaints",
  "get_student_safety",
  "get_student_notifications",
  "get_student_services",
  "get_student_pending",
  "get_student_briefing",
  "get_student_achievements",
  "get_student_circulars",
  "get_student_activity",
  "get_student_calendar",
] as const satisfies readonly AgentToolIdentity[];

/** Every tool the agent gateway can dispatch. Single source of truth: the
 * gateway's AgentToolName aliases this, so adding a tool here and in
 * ToolAuthorizations is enough — the union can never drift out of sync. */
export type AgentToolIdentity =
  | "get_pending_items" | "get_unnoted_circulars" | "explain_workflow_status" | "draft_action"
  | "get_faculty_context" | "get_faculty_missions" | "get_pending_actions" | "get_scheduled_sessions" | "get_change_set"
  | "get_faculty_dashboard" | "get_faculty_assignments" | "get_faculty_timetable" | "get_faculty_roster"
  | "get_hod_context" | "get_hod_dashboard" | "get_hod_faculty" | "get_hod_contents"
  | "get_hod_schedule" | "get_hod_pulse" | "get_hod_students" | "get_hod_classes"
  | "get_hod_approvals" | "get_hod_academic_status" | "get_hod_attendance_corrections"
  | "get_hod_exam_reviews" | "get_hod_flexible_classes" | "get_hod_oie_bridge" | "get_hod_responsibilities"
  | "get_faculty_attendance" | "get_faculty_marks" | "get_faculty_mentees" | "get_faculty_class_session_status"
  | "get_faculty_study_materials" | "get_faculty_circulars" | "get_faculty_announcements"
  | "get_faculty_support_tickets" | "get_faculty_ai_missions" | "get_faculty_student_academic_history"
  | "get_faculty_attendance_disputes" | "get_faculty_internal_exam_proposals" | "get_faculty_assignment_grading_progress"
  | "get_faculty_mentee_pending_actions" | "get_faculty_class_reviews" | "get_faculty_campus_feed"
  | "get_faculty_calendar_events" | "get_faculty_subject_details" | "get_faculty_permission_tickets"
  | "prepare_attendance" | "prepare_marks"
  | "get_staff_context" | "get_staff_responsibility_summary"
  | "prepare_staff_attendance" | "prepare_staff_duty_action" | "prepare_staff_request"
  | "prepare_staff_request_action" | "prepare_staff_circular_ack" | "prepare_staff_circular_noted"
  | "prepare_staff_profile_update" | "prepare_staff_notification_read" | "prepare_staff_meal_review"
  | "prepare_staff_interest_poll_vote" | "prepare_staff_menu_item_interest" | "prepare_staff_support_ticket"
  | "prepare_staff_support_comment" | "prepare_staff_announcement_dismissal" | "prepare_staff_campus_assistant"
  | "prepare_staff_role_request"
  // ── Student Role Intelligence (READ-ONLY) ──
  | "get_student_context" | "get_student_dashboard" | "get_student_academics"
  | "get_student_attendance" | "get_student_timetable" | "get_student_exams"
  | "get_student_fees" | "get_student_hostel" | "get_student_mess"
  | "get_student_complaints" | "get_student_safety" | "get_student_notifications"
  | "get_student_services" | "get_student_pending" | "get_student_briefing"
  | "get_student_achievements" | "get_student_circulars" | "get_student_activity" | "get_student_calendar"
  | "get_operator_context" | "get_operator_dashboard" | "get_operator_scans" | "get_operator_stats" | "get_operator_pending"
  | "get_supervisor_context" | "get_supervisor_dashboard" | "get_supervisor_pending" | "get_supervisor_escalations" | "get_supervisor_team"
  | "get_sysadmin_context" | "get_sysadmin_dashboard" | "get_sysadmin_pending" | "get_sysadmin_audit"
  | "get_dean_context" | "get_dean_dashboard" | "get_dean_pending"
  | "get_guardian_context" | "get_guardian_dashboard" | "get_guardian_pending"
  | "get_parent_context" | "get_parent_dashboard" | "get_parent_pending"
  | "get_learner_context" | "get_learner_dashboard" | "get_learner_pending"
  | "get_visitor_context" | "get_visitor_dashboard" | "get_visitor_pending"
  | "get_caretaker_context" | "get_caretaker_dashboard" | "get_caretaker_pending"
  | "get_deputy_warden_context" | "get_deputy_warden_dashboard" | "get_deputy_warden_pending"
  | "get_hostel_manager_context" | "get_hostel_manager_dashboard" | "get_hostel_manager_pending"
  | "get_chief_warden_context" | "get_chief_warden_dashboard" | "get_chief_warden_pending"
  | "get_exam_branch_context" | "get_exam_branch_dashboard" | "get_exam_branch_pending"
  | "get_exam_superintendent_context" | "get_exam_superintendent_dashboard" | "get_exam_superintendent_pending"
  | "get_controller_examinations_context" | "get_controller_examinations_dashboard" | "get_controller_examinations_pending"
  | "get_addl_controller_academic_context" | "get_addl_controller_academic_dashboard" | "get_addl_controller_academic_pending"
  | "get_addl_controller_results_context" | "get_addl_controller_results_dashboard" | "get_addl_controller_results_pending"
  | "get_addl_controller_automation_context" | "get_addl_controller_automation_dashboard" | "get_addl_controller_automation_pending"
  | "get_mess_incharge_context" | "get_mess_incharge_dashboard" | "get_mess_incharge_pending"
  | "get_emo_context" | "get_emo_dashboard" | "get_emo_pending"
  | "get_oie_context" | "get_oie_dashboard" | "get_oie_pending"
  | "get_council_context" | "get_council_dashboard" | "get_council_pending"
  | "get_senate_context" | "get_senate_dashboard" | "get_senate_pending"
  | "get_board_of_studies_context" | "get_board_of_studies_dashboard" | "get_board_of_studies_pending"
  | "get_curricular_advisory_context" | "get_curricular_advisory_dashboard" | "get_curricular_advisory_pending"
  | "get_iqac_context" | "get_iqac_dashboard" | "get_iqac_pending"
  | "get_academic_audit_context" | "get_academic_audit_dashboard" | "get_academic_audit_pending"
  | "get_anti_ragging_committee_context" | "get_anti_ragging_committee_dashboard" | "get_anti_ragging_committee_pending"
  | "get_grievance_committee_context" | "get_grievance_committee_dashboard" | "get_grievance_committee_pending"
  | "get_timetable_committee_context" | "get_timetable_committee_dashboard" | "get_timetable_committee_pending"
  | "get_estate_committee_context" | "get_estate_committee_dashboard" | "get_estate_committee_pending"
  | "get_hostel_context" | "get_hostel_dashboard" | "get_hostel_pending"
  | "get_worker_context" | "get_worker_dashboard" | "get_worker_pending"
  // ── Principal Role Intelligence (institution-scoped reads + prepares) ──
  | "get_principal_context" | "get_principal_dashboard" | "get_principal_pending_approvals"
  | "get_principal_escalations" | "get_principal_delegations" | "get_principal_governance"
  | "get_principal_emergency_status" | "get_principal_academic_status"
  | "prepare_principal_circular_decision" | "prepare_principal_policy_publication"
  | "prepare_principal_escalation_response" | "prepare_principal_delegation" | "prepare_principal_lockdown"
  // ── Vice Principal Role Intelligence (deputy-governance reads + prepares) ──
  | "get_vp_context" | "get_vp_dashboard" | "get_vp_academics" | "get_vp_pending_approvals"
  | "get_vp_bridge" | "get_vp_exam_access" | "get_vp_class_issues" | "get_vp_hostel_summary" | "get_vp_history"
  | "prepare_vp_escalation" | "prepare_vp_circular_decision" | "prepare_vp_deadline_change"
  | "prepare_vp_exam_access_decision";

/** Roles permitted to invoke Faculty Role Intelligence read tools. Faculty (and
 * elevated academic authorities) only — students and staff are denied. */
export const FACULTY_READ_ROLES = new Set(["faculty", "hod", "dean", "vice_principal", "principal", "admin", "sysadmin", "controller_examinations", "addl_controller_academic", "addl_controller_results"]);

export const FACULTY_READ_TOOLS = [
  "get_faculty_context",
  "get_faculty_dashboard",
  "get_faculty_assignments",
  "get_faculty_timetable",
  "get_faculty_roster",
  "get_faculty_attendance",
  "get_faculty_marks",
  "get_faculty_mentees",
  "get_faculty_class_session_status",
  "get_faculty_study_materials",
  "get_faculty_circulars",
  "get_faculty_announcements",
  "get_faculty_support_tickets",
  "get_faculty_ai_missions",
  "get_faculty_student_academic_history",
  "get_faculty_attendance_disputes",
  "get_faculty_internal_exam_proposals",
  "get_faculty_assignment_grading_progress",
  "get_faculty_mentee_pending_actions",
  "get_faculty_class_reviews",
  "get_faculty_campus_feed",
  "get_faculty_calendar_events",
  "get_faculty_subject_details",
  "get_faculty_permission_tickets",
  // Faculty mission / change-set tools. These operate on the caller's OWN
  // faculty missions (listFacultyMissions filters faculty_id = auth.userId;
  // get_change_set is ownership-scoped via getChangeSetForOwner), so they are
  // gated to the faculty context family instead of falling through to the
  // broad AGENT_READ_ROLES gate.
  "get_faculty_missions",
  "get_pending_actions",
  "get_scheduled_sessions",
  "get_change_set",
] as const satisfies readonly AgentToolIdentity[];

// Staff Role Intelligence read tools. Gated to the staff context family so a
// non-staff role no longer falls through to the broad AGENT_READ_ROLES gate.
// (The staff prepare_* mutation tools are separately gated by AGENT_DRAFT_ROLES.)
export const STAFF_READ_ROLES = new Set(["staff", "admin", "sysadmin"]);
export const STAFF_READ_TOOLS = [
  "get_staff_context",
  "get_staff_responsibility_summary",
] as const satisfies readonly AgentToolIdentity[];

export const HOD_READ_ROLES = new Set(["hod", "admin", "sysadmin", "principal", "vice_principal", "dean"]);
export const HOD_READ_TOOLS = [
  "get_hod_context", "get_hod_dashboard", "get_hod_faculty", "get_hod_contents",
  "get_hod_schedule", "get_hod_pulse", "get_hod_students", "get_hod_classes",
  "get_hod_approvals", "get_hod_academic_status", "get_hod_attendance_corrections",
  "get_hod_exam_reviews", "get_hod_flexible_classes", "get_hod_oie_bridge", "get_hod_responsibilities",
] as const satisfies readonly AgentToolIdentity[];

// ── Executive Role Intelligence (Principal + Vice Principal) ───────────
// The two leadership roles share ONE agent runtime but get DISTINCT tool
// families: the Principal family is institution-scoped and is NOT exposed to
// the Vice Principal; the Vice Principal family is deputy-governance scoped
// and is NOT exposed to the Principal. Admin/sysadmin are the operator
// surface and may run either family (they own the consoles both roles act
// through). Every set below is fail-closed: a role absent from a family's
// set gets a FORBIDDEN from the gateway, not a shared tool list.
export const PRINCIPAL_READ_ROLES = new Set(["principal", "admin", "sysadmin"]);
export const PRINCIPAL_READ_TOOLS = [
  "get_principal_context", "get_principal_dashboard", "get_principal_pending_approvals",
  "get_principal_escalations", "get_principal_delegations", "get_principal_governance",
  "get_principal_emergency_status", "get_principal_academic_status",
] as const satisfies readonly AgentToolIdentity[];
export const PRINCIPAL_PREPARE_ROLES = new Set(["principal", "admin", "sysadmin"]);
export const PRINCIPAL_PREPARE_TOOLS = [
  "prepare_principal_circular_decision", "prepare_principal_policy_publication",
  "prepare_principal_escalation_response", "prepare_principal_delegation", "prepare_principal_lockdown",
] as const satisfies readonly AgentToolIdentity[];

export const VP_READ_ROLES = new Set(["vice_principal", "admin", "sysadmin"]);
export const VP_READ_TOOLS = [
  "get_vp_context", "get_vp_dashboard", "get_vp_academics", "get_vp_pending_approvals",
  "get_vp_bridge", "get_vp_exam_access", "get_vp_class_issues", "get_vp_hostel_summary", "get_vp_history",
] as const satisfies readonly AgentToolIdentity[];
export const VP_PREPARE_ROLES = new Set(["vice_principal", "admin", "sysadmin"]);
export const VP_PREPARE_TOOLS = [
  "prepare_vp_escalation", "prepare_vp_circular_decision", "prepare_vp_deadline_change",
  "prepare_vp_exam_access_decision",
] as const satisfies readonly AgentToolIdentity[];

// ── Operator Role Intelligence (READ-ONLY) ─────────────────────────────
export const OPERATOR_READ_ROLES = new Set(["operator", "supervisor", "admin", "sysadmin"]);
export const OPERATOR_READ_TOOLS = [
  "get_operator_context", "get_operator_dashboard", "get_operator_scans",
  "get_operator_stats", "get_operator_pending",
] as const satisfies readonly AgentToolIdentity[];

// ── Supervisor Role Intelligence (READ-ONLY) ───────────────────────────
export const SUPERVISOR_READ_ROLES = new Set(["supervisor", "admin", "sysadmin"]);
export const SUPERVISOR_READ_TOOLS = [
  "get_supervisor_context", "get_supervisor_dashboard", "get_supervisor_pending",
  "get_supervisor_escalations", "get_supervisor_team",
] as const satisfies readonly AgentToolIdentity[];

// ── Sysadmin Role Intelligence (READ-ONLY) ─────────────────────────────
export const SYSADMIN_READ_ROLES = new Set(["sysadmin"]);
export const SYSADMIN_READ_TOOLS = [
  "get_sysadmin_context", "get_sysadmin_dashboard", "get_sysadmin_pending", "get_sysadmin_audit",
] as const satisfies readonly AgentToolIdentity[];

export const DEAN_READ_ROLES = new Set(["dean", "admin", "sysadmin"]);
export const DEAN_READ_TOOLS = [
  "get_dean_context", "get_dean_dashboard", "get_dean_pending",
] as const satisfies readonly AgentToolIdentity[];

export const GUARDIAN_READ_ROLES = new Set(["guardian", "admin", "sysadmin"]);
export const GUARDIAN_READ_TOOLS = [
  "get_guardian_context", "get_guardian_dashboard", "get_guardian_pending",
] as const satisfies readonly AgentToolIdentity[];

export const PARENT_READ_ROLES = new Set(["parent", "admin", "sysadmin"]);
export const PARENT_READ_TOOLS = [
  "get_parent_context", "get_parent_dashboard", "get_parent_pending",
] as const satisfies readonly AgentToolIdentity[];

export const LEARNER_READ_ROLES = new Set(["learner", "admin", "sysadmin"]);
export const LEARNER_READ_TOOLS = [
  "get_learner_context", "get_learner_dashboard", "get_learner_pending",
] as const satisfies readonly AgentToolIdentity[];

export const VISITOR_READ_ROLES = new Set(["visitor", "admin", "sysadmin"]);
export const VISITOR_READ_TOOLS = [
  "get_visitor_context", "get_visitor_dashboard", "get_visitor_pending",
] as const satisfies readonly AgentToolIdentity[];

export const CARETAKER_READ_ROLES = new Set(["caretaker", "admin", "sysadmin"]);
export const CARETAKER_READ_TOOLS = [
  "get_caretaker_context", "get_caretaker_dashboard", "get_caretaker_pending",
] as const satisfies readonly AgentToolIdentity[];

export const DEPUTYWARDEN_READ_ROLES = new Set(["deputy_warden", "admin", "sysadmin"]);
export const DEPUTYWARDEN_READ_TOOLS = [
  "get_deputy_warden_context", "get_deputy_warden_dashboard", "get_deputy_warden_pending",
] as const satisfies readonly AgentToolIdentity[];

export const HOSTELMANAGER_READ_ROLES = new Set(["hostel_manager", "admin", "sysadmin"]);
export const HOSTELMANAGER_READ_TOOLS = [
  "get_hostel_manager_context", "get_hostel_manager_dashboard", "get_hostel_manager_pending",
] as const satisfies readonly AgentToolIdentity[];

export const CHIEFWARDEN_READ_ROLES = new Set(["chief_warden", "admin", "sysadmin"]);
export const CHIEFWARDEN_READ_TOOLS = [
  "get_chief_warden_context", "get_chief_warden_dashboard", "get_chief_warden_pending",
] as const satisfies readonly AgentToolIdentity[];

export const EXAMBRANCH_READ_ROLES = new Set(["exam_branch", "admin", "sysadmin"]);
export const EXAMBRANCH_READ_TOOLS = [
  "get_exam_branch_context", "get_exam_branch_dashboard", "get_exam_branch_pending",
] as const satisfies readonly AgentToolIdentity[];

export const EXAMSUPERINTENDENT_READ_ROLES = new Set(["exam_superintendent", "admin", "sysadmin"]);
export const EXAMSUPERINTENDENT_READ_TOOLS = [
  "get_exam_superintendent_context", "get_exam_superintendent_dashboard", "get_exam_superintendent_pending",
] as const satisfies readonly AgentToolIdentity[];

export const CONTROLLEREXAMINATIONS_READ_ROLES = new Set(["controller_examinations", "admin", "sysadmin"]);
export const CONTROLLEREXAMINATIONS_READ_TOOLS = [
  "get_controller_examinations_context", "get_controller_examinations_dashboard", "get_controller_examinations_pending",
] as const satisfies readonly AgentToolIdentity[];

export const ADDLCONTROLLERACADEMIC_READ_ROLES = new Set(["addl_controller_academic", "admin", "sysadmin"]);
export const ADDLCONTROLLERACADEMIC_READ_TOOLS = [
  "get_addl_controller_academic_context", "get_addl_controller_academic_dashboard", "get_addl_controller_academic_pending",
] as const satisfies readonly AgentToolIdentity[];

export const ADDLCONTROLLERRESULTS_READ_ROLES = new Set(["addl_controller_results", "admin", "sysadmin"]);
export const ADDLCONTROLLERRESULTS_READ_TOOLS = [
  "get_addl_controller_results_context", "get_addl_controller_results_dashboard", "get_addl_controller_results_pending",
] as const satisfies readonly AgentToolIdentity[];

export const ADDLCONTROLLERAUTOMATION_READ_ROLES = new Set(["addl_controller_automation", "admin", "sysadmin"]);
export const ADDLCONTROLLERAUTOMATION_READ_TOOLS = [
  "get_addl_controller_automation_context", "get_addl_controller_automation_dashboard", "get_addl_controller_automation_pending",
] as const satisfies readonly AgentToolIdentity[];

export const MESSINCHARGE_READ_ROLES = new Set(["mess_incharge", "admin", "sysadmin"]);
export const MESSINCHARGE_READ_TOOLS = [
  "get_mess_incharge_context", "get_mess_incharge_dashboard", "get_mess_incharge_pending",
] as const satisfies readonly AgentToolIdentity[];

export const EMO_READ_ROLES = new Set(["emo", "admin", "sysadmin"]);
export const EMO_READ_TOOLS = [
  "get_emo_context", "get_emo_dashboard", "get_emo_pending",
] as const satisfies readonly AgentToolIdentity[];

export const OIE_READ_ROLES = new Set(["oie", "admin", "sysadmin"]);
export const OIE_READ_TOOLS = [
  "get_oie_context", "get_oie_dashboard", "get_oie_pending",
] as const satisfies readonly AgentToolIdentity[];

export const COUNCIL_READ_ROLES = new Set(["council", "admin", "sysadmin"]);
export const COUNCIL_READ_TOOLS = [
  "get_council_context", "get_council_dashboard", "get_council_pending",
] as const satisfies readonly AgentToolIdentity[];

export const SENATE_READ_ROLES = new Set(["senate", "admin", "sysadmin"]);
export const SENATE_READ_TOOLS = [
  "get_senate_context", "get_senate_dashboard", "get_senate_pending",
] as const satisfies readonly AgentToolIdentity[];

export const BOARDOFSTUDIES_READ_ROLES = new Set(["board_of_studies", "admin", "sysadmin"]);
export const BOARDOFSTUDIES_READ_TOOLS = [
  "get_board_of_studies_context", "get_board_of_studies_dashboard", "get_board_of_studies_pending",
] as const satisfies readonly AgentToolIdentity[];

export const CURRICULARADVISORY_READ_ROLES = new Set(["curricular_advisory", "admin", "sysadmin"]);
export const CURRICULARADVISORY_READ_TOOLS = [
  "get_curricular_advisory_context", "get_curricular_advisory_dashboard", "get_curricular_advisory_pending",
] as const satisfies readonly AgentToolIdentity[];

export const IQAC_READ_ROLES = new Set(["iqac", "admin", "sysadmin"]);
export const IQAC_READ_TOOLS = [
  "get_iqac_context", "get_iqac_dashboard", "get_iqac_pending",
] as const satisfies readonly AgentToolIdentity[];

export const ACADEMICAUDIT_READ_ROLES = new Set(["academic_audit", "admin", "sysadmin"]);
export const ACADEMICAUDIT_READ_TOOLS = [
  "get_academic_audit_context", "get_academic_audit_dashboard", "get_academic_audit_pending",
] as const satisfies readonly AgentToolIdentity[];

export const ANTIRAGGINGCOMMITTEE_READ_ROLES = new Set(["anti_ragging_committee", "admin", "sysadmin"]);
export const ANTIRAGGINGCOMMITTEE_READ_TOOLS = [
  "get_anti_ragging_committee_context", "get_anti_ragging_committee_dashboard", "get_anti_ragging_committee_pending",
] as const satisfies readonly AgentToolIdentity[];

export const GRIEVANCECOMMITTEE_READ_ROLES = new Set(["grievance_committee", "admin", "sysadmin"]);
export const GRIEVANCECOMMITTEE_READ_TOOLS = [
  "get_grievance_committee_context", "get_grievance_committee_dashboard", "get_grievance_committee_pending",
] as const satisfies readonly AgentToolIdentity[];

export const TIMETABLECOMMITTEE_READ_ROLES = new Set(["timetable_committee", "admin", "sysadmin"]);
export const TIMETABLECOMMITTEE_READ_TOOLS = [
  "get_timetable_committee_context", "get_timetable_committee_dashboard", "get_timetable_committee_pending",
] as const satisfies readonly AgentToolIdentity[];

export const ESTATECOMMITTEE_READ_ROLES = new Set(["estate_committee", "admin", "sysadmin"]);
export const ESTATECOMMITTEE_READ_TOOLS = [
  "get_estate_committee_context", "get_estate_committee_dashboard", "get_estate_committee_pending",
] as const satisfies readonly AgentToolIdentity[];

export const HOSTEL_READ_ROLES = new Set(["hostel", "admin", "sysadmin"]);
export const HOSTEL_READ_TOOLS = [
  "get_hostel_context", "get_hostel_dashboard", "get_hostel_pending",
] as const satisfies readonly AgentToolIdentity[];

export const WORKER_READ_ROLES = new Set(["worker", "admin", "sysadmin"]);
export const WORKER_READ_TOOLS = [
  "get_worker_context", "get_worker_dashboard", "get_worker_pending",
] as const satisfies readonly AgentToolIdentity[];

export function canInvokeAgentTool(
  role: string,
  toolName: AgentToolIdentity,
  _scope?: string,
): boolean {
  // Executive prepare tools are family-specific and must be checked BEFORE
  // the generic draft gate: a vice_principal must not inherit the
  // principal's prepare tools (and vice versa) merely because both are in
  // AGENT_DRAFT_ROLES.
  if ((PRINCIPAL_PREPARE_TOOLS as readonly string[]).includes(toolName)) {
    return PRINCIPAL_PREPARE_ROLES.has(role);
  }
  if ((VP_PREPARE_TOOLS as readonly string[]).includes(toolName)) {
    return VP_PREPARE_ROLES.has(role);
  }
  // Executive read tools, likewise family-specific (fail-closed to the other
  // leadership role).
  if ((PRINCIPAL_READ_TOOLS as readonly string[]).includes(toolName)) {
    return PRINCIPAL_READ_ROLES.has(role);
  }
  if ((VP_READ_TOOLS as readonly string[]).includes(toolName)) {
    return VP_READ_ROLES.has(role);
  }

  const isDraft = toolName === "draft_action" || toolName === "prepare_attendance" || toolName === "prepare_marks"
    || toolName.startsWith("prepare_staff_");
  if (isDraft) {
    return AGENT_DRAFT_ROLES.has(role);
  }
  // Student Role Intelligence tools are self-scoped read tools: only the
  // student themselves may invoke them. This is stricter than the generic
  // AGENT_READ_ROLES gate — a faculty member asking for student data through
  // the conversational surface gets denied, and must use the student APIs.
  if (STUDENT_READ_TOOLS.includes(toolName as (typeof STUDENT_READ_TOOLS)[number])) {
    return STUDENT_READ_ROLES.has(role);
  }
  if (FACULTY_READ_TOOLS.includes(toolName as (typeof FACULTY_READ_TOOLS)[number])) {
    return FACULTY_READ_ROLES.has(role);
  }
  // Staff Role Intelligence read tools are staff-context scoped: only staff
  // (and the admin escalation pair) may invoke them. Stricter than the generic
  // AGENT_READ_ROLES gate — a student/faculty asking for staff data through the
  // conversational surface gets denied.
  if (STAFF_READ_TOOLS.includes(toolName as (typeof STAFF_READ_TOOLS)[number])) {
    return STAFF_READ_ROLES.has(role);
  }
  if (HOD_READ_TOOLS.includes(toolName as (typeof HOD_READ_TOOLS)[number])) {
    return HOD_READ_ROLES.has(role);
  }
  if (OPERATOR_READ_TOOLS.includes(toolName as (typeof OPERATOR_READ_TOOLS)[number])) {
    return OPERATOR_READ_ROLES.has(role);
  }
  if (SUPERVISOR_READ_TOOLS.includes(toolName as (typeof SUPERVISOR_READ_TOOLS)[number])) {
    return SUPERVISOR_READ_ROLES.has(role);
  }
  if (SYSADMIN_READ_TOOLS.includes(toolName as (typeof SYSADMIN_READ_TOOLS)[number])) {
    return SYSADMIN_READ_ROLES.has(role);
  }
  if (DEAN_READ_TOOLS.includes(toolName as (typeof DEAN_READ_TOOLS)[number])) {
    return DEAN_READ_ROLES.has(role);
  }
  if (GUARDIAN_READ_TOOLS.includes(toolName as (typeof GUARDIAN_READ_TOOLS)[number])) {
    return GUARDIAN_READ_ROLES.has(role);
  }
  if (PARENT_READ_TOOLS.includes(toolName as (typeof PARENT_READ_TOOLS)[number])) {
    return PARENT_READ_ROLES.has(role);
  }
  if (LEARNER_READ_TOOLS.includes(toolName as (typeof LEARNER_READ_TOOLS)[number])) {
    return LEARNER_READ_ROLES.has(role);
  }
  if (VISITOR_READ_TOOLS.includes(toolName as (typeof VISITOR_READ_TOOLS)[number])) {
    return VISITOR_READ_ROLES.has(role);
  }
  if (CARETAKER_READ_TOOLS.includes(toolName as (typeof CARETAKER_READ_TOOLS)[number])) {
    return CARETAKER_READ_ROLES.has(role);
  }
  if (DEPUTYWARDEN_READ_TOOLS.includes(toolName as (typeof DEPUTYWARDEN_READ_TOOLS)[number])) {
    return DEPUTYWARDEN_READ_ROLES.has(role);
  }
  if (HOSTELMANAGER_READ_TOOLS.includes(toolName as (typeof HOSTELMANAGER_READ_TOOLS)[number])) {
    return HOSTELMANAGER_READ_ROLES.has(role);
  }
  if (CHIEFWARDEN_READ_TOOLS.includes(toolName as (typeof CHIEFWARDEN_READ_TOOLS)[number])) {
    return CHIEFWARDEN_READ_ROLES.has(role);
  }
  if (EXAMBRANCH_READ_TOOLS.includes(toolName as (typeof EXAMBRANCH_READ_TOOLS)[number])) {
    return EXAMBRANCH_READ_ROLES.has(role);
  }
  if (EXAMSUPERINTENDENT_READ_TOOLS.includes(toolName as (typeof EXAMSUPERINTENDENT_READ_TOOLS)[number])) {
    return EXAMSUPERINTENDENT_READ_ROLES.has(role);
  }
  if (CONTROLLEREXAMINATIONS_READ_TOOLS.includes(toolName as (typeof CONTROLLEREXAMINATIONS_READ_TOOLS)[number])) {
    return CONTROLLEREXAMINATIONS_READ_ROLES.has(role);
  }
  if (ADDLCONTROLLERACADEMIC_READ_TOOLS.includes(toolName as (typeof ADDLCONTROLLERACADEMIC_READ_TOOLS)[number])) {
    return ADDLCONTROLLERACADEMIC_READ_ROLES.has(role);
  }
  if (ADDLCONTROLLERRESULTS_READ_TOOLS.includes(toolName as (typeof ADDLCONTROLLERRESULTS_READ_TOOLS)[number])) {
    return ADDLCONTROLLERRESULTS_READ_ROLES.has(role);
  }
  if (ADDLCONTROLLERAUTOMATION_READ_TOOLS.includes(toolName as (typeof ADDLCONTROLLERAUTOMATION_READ_TOOLS)[number])) {
    return ADDLCONTROLLERAUTOMATION_READ_ROLES.has(role);
  }
  if (MESSINCHARGE_READ_TOOLS.includes(toolName as (typeof MESSINCHARGE_READ_TOOLS)[number])) {
    return MESSINCHARGE_READ_ROLES.has(role);
  }
  if (EMO_READ_TOOLS.includes(toolName as (typeof EMO_READ_TOOLS)[number])) {
    return EMO_READ_ROLES.has(role);
  }
  if (OIE_READ_TOOLS.includes(toolName as (typeof OIE_READ_TOOLS)[number])) {
    return OIE_READ_ROLES.has(role);
  }
  if (COUNCIL_READ_TOOLS.includes(toolName as (typeof COUNCIL_READ_TOOLS)[number])) {
    return COUNCIL_READ_ROLES.has(role);
  }
  if (SENATE_READ_TOOLS.includes(toolName as (typeof SENATE_READ_TOOLS)[number])) {
    return SENATE_READ_ROLES.has(role);
  }
  if (BOARDOFSTUDIES_READ_TOOLS.includes(toolName as (typeof BOARDOFSTUDIES_READ_TOOLS)[number])) {
    return BOARDOFSTUDIES_READ_ROLES.has(role);
  }
  if (CURRICULARADVISORY_READ_TOOLS.includes(toolName as (typeof CURRICULARADVISORY_READ_TOOLS)[number])) {
    return CURRICULARADVISORY_READ_ROLES.has(role);
  }
  if (IQAC_READ_TOOLS.includes(toolName as (typeof IQAC_READ_TOOLS)[number])) {
    return IQAC_READ_ROLES.has(role);
  }
  if (ACADEMICAUDIT_READ_TOOLS.includes(toolName as (typeof ACADEMICAUDIT_READ_TOOLS)[number])) {
    return ACADEMICAUDIT_READ_ROLES.has(role);
  }
  if (ANTIRAGGINGCOMMITTEE_READ_TOOLS.includes(toolName as (typeof ANTIRAGGINGCOMMITTEE_READ_TOOLS)[number])) {
    return ANTIRAGGINGCOMMITTEE_READ_ROLES.has(role);
  }
  if (GRIEVANCECOMMITTEE_READ_TOOLS.includes(toolName as (typeof GRIEVANCECOMMITTEE_READ_TOOLS)[number])) {
    return GRIEVANCECOMMITTEE_READ_ROLES.has(role);
  }
  if (TIMETABLECOMMITTEE_READ_TOOLS.includes(toolName as (typeof TIMETABLECOMMITTEE_READ_TOOLS)[number])) {
    return TIMETABLECOMMITTEE_READ_ROLES.has(role);
  }
  if (ESTATECOMMITTEE_READ_TOOLS.includes(toolName as (typeof ESTATECOMMITTEE_READ_TOOLS)[number])) {
    return ESTATECOMMITTEE_READ_ROLES.has(role);
  }
  if (HOSTEL_READ_TOOLS.includes(toolName as (typeof HOSTEL_READ_TOOLS)[number])) {
    return HOSTEL_READ_ROLES.has(role);
  }
  if (WORKER_READ_TOOLS.includes(toolName as (typeof WORKER_READ_TOOLS)[number])) {
    return WORKER_READ_ROLES.has(role);
  }
  // Generic campus-wide read tools (circulars, pending items, workflow status)
  // are intentionally NOT role-specific: they return data every authenticated
  // read role may see, so they ride the broad AGENT_READ_ROLES gate. They are
  // listed explicitly here (and in ToolAuthorizations) so the fail-closed
  // return below cannot accidentally deny them. Previously these relied on the
  // unknown-name fallback, which also granted fabricated names — that is now
  // closed.
  if (GENERIC_READ_TOOLS.includes(toolName as (typeof GENERIC_READ_TOOLS)[number])) {
    return AGENT_READ_ROLES.has(role);
  }
  // Fail-closed (Phase E §D): an unknown tool name is denied unconditionally.
  // The previous fallback granted ANY unregistered name to every role in
  // AGENT_READ_ROLES — a fabricated tool name (e.g. "get_admin_everything")
  // would pass the execution gate. Real tools are all present in
  // ToolAuthorizations (asserted by tests/unit/permission-engine-fail-closed
  // .test.ts), so this only rejects names the engine does not know.
  return false;
}

export interface DenyReason {
  code: "NO_SUCH_TOOL" | "MISSING_CAPABILITY" | "TENANT_MISMATCH" | "NO_CREDENTIAL" | "SCOPED_OUT";
  detail: string;
}

export type PermissionDecision =
  | { ok: true; credential: CredentialRecord; authorization: ToolAuthorization }
  | { ok: false; reason: DenyReason };

/**
 * Decide, deterministically, whether `ctx` may run `action` and return the
 * credential to use. Fails closed on any missing element.
 */
export async function authorize(
  action: ToolAction,
  ctx: PermissionContext,
  lookup: CredentialLookup,
): Promise<PermissionDecision> {
  const auth = ToolAuthorizations[action.action];
  if (!auth) {
    return { ok: false, reason: { code: "NO_SUCH_TOOL", detail: `unknown tool '${action.action}'` } };
  }

  const missing = auth.requiredCapabilities.filter((c) => !ctx.capabilities.includes(c));
  if (missing.length) {
    return {
      ok: false,
      reason: { code: "MISSING_CAPABILITY", detail: `role '${ctx.role}' lacks ${missing.join(", ")}` },
    };
  }

  // scope check: provider must match the tool's expected provider (scoped_out)
  if (auth.provider && !ctx.capabilities.includes("provider." + auth.provider)) {
    // If the capability model doesn't tag provider grants, fall through and rely
    // on the credential lookup returning null when out of scope.
  }

  const credential = await lookup(ctx.tenantId, ctx.userId, auth.provider ?? "");
  if (!credential) {
    return { ok: false, reason: { code: "NO_CREDENTIAL", detail: `no '${auth.provider}' credential for this user` } };
  }
  if (credential.tenantId !== ctx.tenantId) {
    return { ok: false, reason: { code: "TENANT_MISMATCH", detail: "credential belongs to another tenant" } };
  }

  logger.info({ tool: auth.tool, tenantId: ctx.tenantId, userId: ctx.userId, provider: auth.provider }, "tool authorized");
  return { ok: true, credential, authorization: auth };
}

/**
 * Execute an authorized tool. The credential is injected HERE only. The model
 * never sees it; the audit record stores params + provider, never the secret.
 */
export async function executeTool(
  action: ToolAction,
  credential: CredentialRecord,
  runner: (tool: string, params: Record<string, unknown>) => Promise<unknown>,
): Promise<unknown> {
  const result = await runner(action.action, action.parameters ?? {});
  logger.info({ tool: action.action, provider: credential.provider, outcome: "ok" }, "tool executed");
  return result;
}

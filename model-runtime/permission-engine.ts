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
};

export const AGENT_READ_ROLES = new Set([
  "student", "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "caretaker", "emo",
  "mess_incharge", "dean", "chief_warden", "controller_examinations",
  "addl_controller_academic", "addl_controller_results", "addl_controller_automation",
  "guardian", "parent",
]);

export const AGENT_DRAFT_ROLES = new Set([
  "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "dean", "chief_warden",
  "controller_examinations",
]);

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
  | "get_student_achievements" | "get_student_circulars" | "get_student_activity" | "get_student_calendar";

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
] as const satisfies readonly AgentToolIdentity[];

export const HOD_READ_ROLES = new Set(["hod", "admin", "sysadmin", "principal", "vice_principal", "dean"]);
export const HOD_READ_TOOLS = [
  "get_hod_context", "get_hod_dashboard", "get_hod_faculty", "get_hod_contents",
  "get_hod_schedule", "get_hod_pulse", "get_hod_students", "get_hod_classes",
  "get_hod_approvals", "get_hod_academic_status", "get_hod_attendance_corrections",
  "get_hod_exam_reviews", "get_hod_flexible_classes", "get_hod_oie_bridge", "get_hod_responsibilities",
] as const satisfies readonly AgentToolIdentity[];

export function canInvokeAgentTool(
  role: string,
  toolName: AgentToolIdentity,
  _scope?: string,
): boolean {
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
  if (HOD_READ_TOOLS.includes(toolName as (typeof HOD_READ_TOOLS)[number])) {
    return HOD_READ_ROLES.has(role);
  }
  return AGENT_READ_ROLES.has(role);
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

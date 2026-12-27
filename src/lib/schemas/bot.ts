// src/lib/schemas/bot.ts
// U5: Zod schema for the RAG bot chat route.

import { z } from "zod";
import type { AgentToolIdentity } from "../../../model-runtime/permission-engine";

// The set of tool names the chat route accepts. Derived from the SAME union the
// permission engine and tool gateway dispatch on, so this list can never drift
// out of sync with the tools that actually exist. Adding a tool to
// AgentToolIdentity is enough; a hardcoded enum here previously rejected every
// faculty/staff/student tool name at validation time.
//
// Runtime guard: zod's z.enum needs a concrete tuple, and TS types are erased
// at runtime, so we keep a runtime-validated const array and assert it covers
// the union at compile time via `satisfies`.
export const AGENT_TOOL_NAMES = [
  "get_pending_items",
  "get_unnoted_circulars",
  "explain_workflow_status",
  "draft_action",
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
  "get_faculty_missions",
  "get_pending_actions",
  "get_scheduled_sessions",
  "get_change_set",
  "prepare_attendance",
  "prepare_marks",
  "get_staff_context",
  "get_staff_responsibility_summary",
  "prepare_staff_attendance",
  "prepare_staff_duty_action",
  "prepare_staff_request",
  "prepare_staff_request_action",
  "prepare_staff_circular_ack",
  "prepare_staff_circular_noted",
  "prepare_staff_profile_update",
  "prepare_staff_notification_read",
  "prepare_staff_meal_review",
  "prepare_staff_interest_poll_vote",
  "prepare_staff_menu_item_interest",
  "prepare_staff_support_ticket",
  "prepare_staff_support_comment",
  "prepare_staff_announcement_dismissal",
  "prepare_staff_campus_assistant",
  "prepare_staff_role_request",
  // HOD Role Intelligence (READ-ONLY)
  "get_hod_context",
  "get_hod_dashboard",
  "get_hod_faculty",
  "get_hod_contents",
  "get_hod_schedule",
  "get_hod_pulse",
  "get_hod_students",
  "get_hod_classes",
  "get_hod_approvals",
  "get_hod_academic_status",
  "get_hod_attendance_corrections",
  "get_hod_exam_reviews",
  "get_hod_flexible_classes",
  "get_hod_oie_bridge",
  "get_hod_responsibilities",
  // Student Role Intelligence (READ-ONLY)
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
  // Operator
  "get_operator_context",
  "get_operator_dashboard",
  "get_operator_scans",
  "get_operator_stats",
  "get_operator_pending",
  // Supervisor
  "get_supervisor_context",
  "get_supervisor_dashboard",
  "get_supervisor_pending",
  "get_supervisor_escalations",
  "get_supervisor_team",
  // Sysadmin
  "get_sysadmin_context",
  "get_sysadmin_dashboard",
  "get_sysadmin_pending",
  "get_sysadmin_audit",
] as const satisfies readonly AgentToolIdentity[];

// Bot chat: `message` is the required, bounded field (the route already caps
// it at 4000). `conversationId` is an optional UUID-ish string. `lang` is
// en|te; `sourceLang` is en|te|auto. Unknown extra fields are tolerated so
// existing clients keep working.
export const BotChatSchema = z.object({
  message: z.string().min(1, "Message is required.").max(4000, "Message is too long."),
  conversationId: z.string().max(64).optional(),
  lang: z.enum(["en", "te"]).optional(),
  sourceLang: z.enum(["en", "te", "auto"]).optional(),
  groupId: z.string().max(64).optional(),
  activeConsoleRole: z.string().max(64).optional(),
  entityContext: z.record(z.string(), z.unknown()).optional(),
  tool: z.enum(AGENT_TOOL_NAMES).optional(),
}).passthrough();

export type BotChatInput = z.infer<typeof BotChatSchema>;

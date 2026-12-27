import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { sanitizeAgentPayload } from "./redactor";
import { canInvokeAgentTool, type AgentToolIdentity } from "../../../model-runtime/permission-engine";
import type { FacultyMissionStatus } from "@/lib/faculty/types";

export type AgentToolName = AgentToolIdentity;

export interface DraftActionCard {
  kind: "draft_action";
  action_type: "circular_noted" | "circular_decide" | "circular_remind" | "circular_relay" | "workflow_transition";
  title: string;
  summary: string;
  target_ref: string;
  endpoint: string;
  method: "POST" | "PATCH" | "DELETE";
  payload: Record<string, unknown>;
  requires_confirmation: true;
  approval_chain: string[];
}

export interface AgentToolResult {
  tool: AgentToolName;
  ok: boolean;
  data: unknown;
  draft?: DraftActionCard;
}

export async function getPendingItems(auth: AuthContext): Promise<unknown> {
  const [circularRes, workflowRes] = await Promise.all([
    query<{
      title: string;
      circular_no: string | null;
      deadline: string | null;
      action_required: boolean;
      staff_duty_required: boolean;
      faculty_relay_required: boolean;
    }>(
      `SELECT c.title, c.circular_no, c.deadline,
              c.action_required, c.staff_duty_required, c.faculty_relay_required
         FROM public.circular_requests c
         JOIN public.campus_feed_receipts r
           ON r.feed_id = c.feed_item_id AND r.user_id = $1::uuid
        WHERE c.status = 'published'
          AND r.noted_at IS NULL
        ORDER BY c.action_required DESC, c.deadline ASC NULLS LAST
        LIMIT 15`,
      [auth.userId],
    ).catch(() => ({ rows: [] })),
    query<{
      id: string;
      workflow_key: string | null;
      current_stage: string | null;
      status: string | null;
      updated_at: string | null;
    }>(
      `SELECT wi.id, wi.workflow_key, wi.current_stage, wi.status, wi.updated_at
         FROM public.workflow_instances wi
        WHERE wi.status IN ('pending', 'in_review', 'awaiting_approval')
          AND (wi.assigned_role = $1 OR wi.requester_id = $2::uuid)
        ORDER BY wi.updated_at DESC NULLS LAST
        LIMIT 15`,
      [auth.role, auth.userId],
    ).catch(() => ({ rows: [] })),
  ]);

  return sanitizeAgentPayload(
    {
      role: auth.role,
      unnoted_circulars_count: circularRes.rows.length,
      unnoted_circulars: circularRes.rows,
      pending_workflows_count: workflowRes.rows.length,
      pending_workflows: workflowRes.rows,
    },
    auth.role,
  );
}

export async function getUnnotedCirculars(auth: AuthContext): Promise<unknown> {
  const { rows } = await query<{
    id: string;
    title: string;
    circular_no: string | null;
    issued_by: string | null;
    deadline: string | null;
    action_required: boolean;
    faculty_relay_required: boolean;
    staff_duty_required: boolean;
  }>(
    `SELECT c.id, c.title, c.circular_no, c.issued_by, c.deadline,
            c.action_required, c.faculty_relay_required, c.staff_duty_required
       FROM public.circular_requests c
       JOIN public.campus_feed_receipts r
         ON r.feed_id = c.feed_item_id AND r.user_id = $1::uuid
      WHERE c.status = 'published'
        AND r.noted_at IS NULL
      ORDER BY c.action_required DESC, c.deadline ASC NULLS LAST
      LIMIT 25`,
    [auth.userId],
  ).catch(() => ({ rows: [] }));

  return sanitizeAgentPayload(
    {
      role: auth.role,
      count: rows.length,
      items: rows.map((r) => ({
        circular_no: r.circular_no ?? "CIRCULAR",
        title: r.title,
        issued_by: r.issued_by,
        deadline: r.deadline,
        action_required: r.action_required || r.faculty_relay_required || r.staff_duty_required,
      })),
    },
    auth.role,
  );
}

export async function explainWorkflowStatus(
  auth: AuthContext,
  targetRef?: string,
): Promise<unknown> {
  const ref = (targetRef ?? "").trim();
  if (!ref) {
    return sanitizeAgentPayload(
      {
        status: "no_target",
        explanation: "Specify a circular number, pass reference, or workflow key to inspect its current stage and blockers.",
      },
      auth.role,
    );
  }

  const { rows: circRows } = await query<{
    title: string;
    circular_no: string | null;
    status: string;
    deadline: string | null;
    issued_by: string | null;
  }>(
    `SELECT title, circular_no, status, deadline, issued_by
       FROM public.circular_requests
      WHERE circular_no ILIKE $1 OR title ILIKE $2
      ORDER BY created_at DESC
      LIMIT 3`,
    [ref, `%${ref}%`],
  ).catch(() => ({ rows: [] }));

  if (circRows.length > 0) {
    const c = circRows[0];
    return sanitizeAgentPayload(
      {
        kind: "circular",
        reference: c.circular_no ?? c.title,
        title: c.title,
        status: c.status,
        deadline: c.deadline,
        issued_by: c.issued_by,
        next_step:
          c.status === "published"
            ? "Recipients must mark Noted (and relay if faculty_relay_required)."
            : `Awaiting approval/publication (current status: ${c.status}).`,
      },
      auth.role,
    );
  }

  return sanitizeAgentPayload(
    {
      kind: "workflow",
      reference: ref,
      status: "not_found_in_scope",
      explanation: `No active circular or workflow matching "${ref}" was found within your ${auth.role} scope.`,
    },
    auth.role,
  );
}

export function buildDraftAction(
  auth: AuthContext,
  params: {
    action_type: DraftActionCard["action_type"];
    target_ref: string;
    title?: string;
    summary?: string;
    payload?: Record<string, unknown>;
  },
): DraftActionCard {
  const endpointMap: Record<DraftActionCard["action_type"], string> = {
    circular_noted: `/api/circulars/${encodeURIComponent(params.target_ref)}/noted`,
    circular_decide: `/api/circulars/${encodeURIComponent(params.target_ref)}/decide`,
    circular_remind: `/api/circulars/${encodeURIComponent(params.target_ref)}/remind`,
    circular_relay: `/api/circulars/${encodeURIComponent(params.target_ref)}/relay`,
    workflow_transition: `/api/workflows/${encodeURIComponent(params.target_ref)}/transition`,
  };

  return sanitizeAgentPayload(
    {
      kind: "draft_action",
      action_type: params.action_type,
      title: params.title ?? `Proposed ${params.action_type.replace("_", " ")}`,
      summary: params.summary ?? `Prepared by agent for ${auth.role} confirmation.`,
      target_ref: params.target_ref,
      endpoint: endpointMap[params.action_type],
      method: "POST",
      payload: params.payload ?? {},
      requires_confirmation: true,
      approval_chain: [auth.role],
    },
    auth.role,
  );
}

// ── Faculty context resolver ──────────────────────────────────────────────

async function getFacultyContext(auth: AuthContext): Promise<unknown> {
  const { resolveFacultyAssignmentContext } = await import("@/lib/faculty/context-resolver");
  const ctx = await resolveFacultyAssignmentContext(auth);
  return sanitizeAgentPayload({ role: auth.role, ...ctx }, auth.role);
}

async function getFacultyMissions(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { listFacultyMissions } = await import("@/lib/faculty/mission");
  const status = typeof args.status === "string" ? (args.status as FacultyMissionStatus) : undefined;
  const limit = typeof args.limit === "number" ? args.limit : 50;
  const offset = typeof args.offset === "number" ? args.offset : 0;
  const missions = await listFacultyMissions({ auth, status, limit, offset });
  return sanitizeAgentPayload({ role: auth.role, missions }, auth.role);
}

async function getPendingActions(auth: AuthContext): Promise<unknown> {
  const { resolveFacultyAssignmentContext } = await import("@/lib/faculty/context-resolver");
  const { listFacultyMissions } = await import("@/lib/faculty/mission");

  const [ctx, missions] = await Promise.all([
    resolveFacultyAssignmentContext(auth),
    listFacultyMissions({ auth, limit: 100 }),
  ]);

  // Pending actions = missions awaiting confirmation + disputes + upcoming deadlines
  const pending = missions.filter(
    (m) =>
      m.status === "AWAITING_CONFIRMATION" ||
      m.status === "NEEDS_CORRECTION" ||
      m.status === "REQUESTED",
  );

  const disputes = ctx.pendingOperations.map((op) => ({
    id: op.id,
    type: op.type,
    title: op.title,
    deadline: op.deadline,
    urgency: op.urgency,
  }));

  return sanitizeAgentPayload(
    {
      role: auth.role,
      pendingActions: pending.map((m) => ({
        id: m.id,
        type: m.operationType,
        title: m.originalRequest,
        status: m.status,
        deadline: null,
        urgency: "medium" as const,
      })),
      disputes,
      scheduledSessions: ctx.scheduledSessions,
    },
    auth.role,
  );
}

async function getScheduledSessions(auth: AuthContext): Promise<unknown> {
  const { resolveFacultyAssignmentContext } = await import("@/lib/faculty/context-resolver");
  const ctx = await resolveFacultyAssignmentContext(auth);
  return sanitizeAgentPayload(
    { role: auth.role, scheduledSessions: ctx.scheduledSessions },
    auth.role,
  );
}

async function getChangeSet(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getChangeSetById } = await import("@/lib/faculty/changeset");
  const changeSetId = typeof args.change_set_id === "string" ? args.change_set_id : undefined;
  if (!changeSetId) {
    return { error: "MISSING_CHANGE_SET_ID" };
  }
  const cs = await getChangeSetById({ changeSetId });
  if (!cs) return { error: "CHANGE_SET_NOT_FOUND" };
  return sanitizeAgentPayload({ role: auth.role, changeSet: cs }, auth.role);
}

async function prepareAttendance(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareAttendanceMission } = await import("@/lib/agent/tools/faculty/attendance");
  return prepareAttendanceMission(auth, args);
}

async function prepareMarks(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareMarksMission } = await import("@/lib/agent/tools/faculty/marks");
  return prepareMarksMission(auth, args);
}

// ── HOD Role Intelligence (READ-ONLY) ────────────────────────────────────
async function getHodContextTool(auth: AuthContext): Promise<unknown> {
  const { getHodContext } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodContext(auth)) as unknown;
}
async function getHodDashboardTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodDashboard } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodDashboard(auth, args)) as unknown;
}
async function getHodFacultyTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodFaculty } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodFaculty(auth, args)) as unknown;
}
async function getHodContentsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodContents } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodContents(auth, args)) as unknown;
}
async function getHodScheduleTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodSchedule } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodSchedule(auth, args)) as unknown;
}
async function getHodPulseTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodPulse } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodPulse(auth, args)) as unknown;
}
async function getHodStudentsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodStudents } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodStudents(auth, args)) as unknown;
}
async function getHodClassesTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodClasses } = await import("@/lib/agent/tools/hod/read-tools");
  return (await getHodClasses(auth, args)) as unknown;
}
async function getHodApprovalsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getHodApprovals } = await import("@/lib/agent/tools/hod/monitor-tools");
  return (await getHodApprovals(auth, args)) as unknown;
}
async function getHodAcademicStatusTool(auth: AuthContext): Promise<unknown> {
  const { getHodAcademicStatus } = await import("@/lib/agent/tools/hod/monitor-tools");
  return (await getHodAcademicStatus(auth)) as unknown;
}
async function getHodAttendanceCorrectionsTool(auth: AuthContext): Promise<unknown> {
  const { getHodAttendanceCorrections } = await import("@/lib/agent/tools/hod/monitor-tools");
  return (await getHodAttendanceCorrections(auth)) as unknown;
}
async function getHodExamReviewsTool(auth: AuthContext): Promise<unknown> {
  const { getHodExamReviews } = await import("@/lib/agent/tools/hod/monitor-tools");
  return (await getHodExamReviews(auth)) as unknown;
}
async function getHodFlexibleClassesTool(auth: AuthContext): Promise<unknown> {
  const { getHodFlexibleClasses } = await import("@/lib/agent/tools/hod/monitor-tools");
  return (await getHodFlexibleClasses(auth)) as unknown;
}
async function getHodOieBridgeTool(auth: AuthContext): Promise<unknown> {
  const { getHodOieBridge } = await import("@/lib/agent/tools/hod/monitor-tools");
  return (await getHodOieBridge(auth)) as unknown;
}
async function getHodResponsibilitiesTool(auth: AuthContext): Promise<unknown> {
  const { getHodPendingResponsibilities } = await import("@/lib/agent/tools/hod/monitor-tools");
  return (await getHodPendingResponsibilities(auth)) as unknown;
}

// ── Faculty Role Intelligence (READ-ONLY) ────────────────────────────────
async function getFacultyDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyDashboard } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyDashboard(auth)) as unknown;
}
async function getFacultyAssignmentsTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyAssignments } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyAssignments(auth)) as unknown;
}
async function getFacultyTimetableTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyTimetable } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyTimetable(auth)) as unknown;
}
async function getFacultyRosterTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyRoster } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyRoster(auth, args)) as unknown;
}
async function getFacultyAttendanceTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyAttendance } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyAttendance(auth, args)) as unknown;
}
async function getFacultyMarksTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyMarks } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyMarks(auth, args)) as unknown;
}
async function getFacultyMenteesTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyMentees } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyMentees(auth)) as unknown;
}
async function getFacultyClassSessionStatusTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyClassSessionStatus } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyClassSessionStatus(auth)) as unknown;
}
async function getFacultyStudyMaterialsTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyStudyMaterials } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyStudyMaterials(auth)) as unknown;
}
async function getFacultyCircularsTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyCirculars } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyCirculars(auth)) as unknown;
}
async function getFacultyAnnouncementsTool(auth: AuthContext): Promise<unknown> {
  const { getFacultyAnnouncements } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyAnnouncements(auth)) as unknown;
}
async function getFacultySupportTicketsTool(auth: AuthContext): Promise<unknown> {
  const { getFacultySupportTickets } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultySupportTickets(auth)) as unknown;
}
async function getFacultyAiMissionsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyAiMissions } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyAiMissions(auth, args)) as unknown;
}
async function getFacultyStudentAcademicHistoryTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyStudentAcademicHistory } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyStudentAcademicHistory(auth, args)) as unknown;
}
async function getFacultyAttendanceDisputesTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyAttendanceDisputes } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyAttendanceDisputes(auth)) as unknown;
}
async function getFacultyInternalExamProposalsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyInternalExamProposals } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyInternalExamProposals(auth)) as unknown;
}
async function getFacultyAssignmentGradingProgressTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyAssignmentGradingProgress } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyAssignmentGradingProgress(auth)) as unknown;
}
async function getFacultyMenteePendingActionsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyMenteePendingActions } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyMenteePendingActions(auth)) as unknown;
}
async function getFacultyClassReviewsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyClassReviews } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyClassReviews(auth)) as unknown;
}
async function getFacultyCampusFeedTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyCampusFeed } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyCampusFeed(auth)) as unknown;
}
async function getFacultyCalendarEventsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyCalendarEvents } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyCalendarEvents(auth)) as unknown;
}
async function getFacultySubjectDetailsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultySubjectDetails } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultySubjectDetails(auth)) as unknown;
}
async function getFacultyPermissionTicketsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getFacultyPermissionTickets } = await import("@/lib/agent/tools/faculty/read-tools");
  return (await getFacultyPermissionTickets(auth)) as unknown;
}

// ── Staff context resolver ──────────────────────────────────────────────

async function getStaffContext(auth: AuthContext): Promise<unknown> {
  const { resolveStaffContext } = await import("@/lib/staff/context-resolver");
  const ctx = await resolveStaffContext(auth);
  return sanitizeAgentPayload({ role: auth.role, ...ctx }, auth.role);
}

async function getStaffResponsibilitySummary(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getStaffResponsibilitySummary } = await import("@/lib/agent/tools/staff/responsibility");
  return getStaffResponsibilitySummary(auth, args);
}

async function prepareStaffAttendanceMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffAttendanceMission } = await import("@/lib/agent/tools/staff/attendance");
  return prepareStaffAttendanceMission(auth, args);
}

async function prepareStaffDutyMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffDutyMission } = await import("@/lib/agent/tools/staff/duties");
  return prepareStaffDutyMission(auth, args);
}

async function prepareStaffRequestMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffRequestMission } = await import("@/lib/agent/tools/staff/requests");
  return prepareStaffRequestMission(auth, args);
}

async function prepareStaffRequestActionMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffRequestActionMission } = await import("@/lib/agent/tools/staff/requests");
  return prepareStaffRequestActionMission(auth, args);
}

async function prepareStaffCircularAckMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffCircularAckMission } = await import("@/lib/agent/tools/staff/circulars");
  return prepareStaffCircularAckMission(auth, args);
}

async function prepareStaffCircularNotedMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffCircularNotedMission } = await import("@/lib/agent/tools/staff/circulars");
  return prepareStaffCircularNotedMission(auth, args);
}

async function prepareStaffProfileUpdateMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffProfileUpdateMission } = await import("@/lib/agent/tools/staff/profile");
  return prepareStaffProfileUpdateMission(auth, args);
}

async function prepareStaffNotificationReadMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffNotificationReadMission } = await import("@/lib/agent/tools/staff/notifications");
  return prepareStaffNotificationReadMission(auth, args);
}

async function prepareStaffMealReviewMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffMealReviewMission } = await import("@/lib/agent/tools/staff/mess");
  return prepareStaffMealReviewMission(auth, args);
}

async function prepareStaffInterestPollVoteMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffInterestPollVoteMission } = await import("@/lib/agent/tools/staff/mess");
  return prepareStaffInterestPollVoteMission(auth, args);
}

async function prepareStaffMenuItemInterestMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffMenuItemInterestMission } = await import("@/lib/agent/tools/staff/mess");
  return prepareStaffMenuItemInterestMission(auth, args);
}

async function prepareStaffSupportTicketMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffSupportTicketMission } = await import("@/lib/agent/tools/staff/support");
  return prepareStaffSupportTicketMission(auth, args);
}

async function prepareStaffSupportCommentMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffSupportCommentMission } = await import("@/lib/agent/tools/staff/support");
  return prepareStaffSupportCommentMission(auth, args);
}

async function prepareStaffAnnouncementDismissalMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffAnnouncementDismissalMission } = await import("@/lib/agent/tools/staff/announcements");
  return prepareStaffAnnouncementDismissalMission(auth, args);
}

async function prepareStaffCampusAssistantMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffCampusAssistantMission } = await import("@/lib/agent/tools/staff/campus-assistant");
  return prepareStaffCampusAssistantMission(auth, args);
}

async function prepareStaffRoleRequestMission(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareStaffRoleRequestMission } = await import("@/lib/agent/tools/staff/role-requests");
  return prepareStaffRoleRequestMission(auth, args);
}

// ── Student Role Intelligence (READ-ONLY) ────────────────────────────────
// Every student tool is a self-scoped read. The gateway enforces role gating
// via canInvokeAgentTool (student-only); these handlers never write and never
// accept a foreign student id — all queries are scoped to auth.userId inside
// the tool modules.

async function getStudentContextTool(auth: AuthContext): Promise<unknown> {
  const { getStudentContext } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentContext(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getStudentDashboard } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentDashboard(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentAcademicsTool(auth: AuthContext): Promise<unknown> {
  const { getStudentAcademics } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentAcademics(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentAttendanceTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getStudentAttendance } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentAttendance(auth, args);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentTimetableTool(auth: AuthContext): Promise<unknown> {
  const { getStudentTimetable } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentTimetable(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentExamsTool(auth: AuthContext): Promise<unknown> {
  const { getStudentExams } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentExams(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentFeesTool(auth: AuthContext): Promise<unknown> {
  const { getStudentFees } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentFees(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentHostelTool(auth: AuthContext): Promise<unknown> {
  const { getStudentHostel } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentHostel(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentMessTool(auth: AuthContext): Promise<unknown> {
  const { getStudentMess } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentMess(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentComplaintsTool(auth: AuthContext): Promise<unknown> {
  const { getStudentComplaints } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentComplaints(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentSafetyTool(auth: AuthContext): Promise<unknown> {
  const { getStudentSafety } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentSafety(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentNotificationsTool(auth: AuthContext): Promise<unknown> {
  const { getStudentNotifications } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentNotifications(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentServicesTool(auth: AuthContext): Promise<unknown> {
  const { getStudentServices } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentServices(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentPendingTool(auth: AuthContext): Promise<unknown> {
  const { getStudentPending } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentPending(auth);
  return sanitizeAgentPayload(result, auth.role);
}

async function getStudentBriefingTool(auth: AuthContext): Promise<unknown> {
  const { getStudentBriefing } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentBriefing(auth);
  return sanitizeAgentPayload(result, auth.role);
}
async function getStudentAchievementsTool(auth: AuthContext): Promise<unknown> {
  const { getStudentAchievements } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentAchievements(auth);
  return sanitizeAgentPayload(result, auth.role);
}
async function getStudentCircularsTool(auth: AuthContext): Promise<unknown> {
  const { getStudentCirculars } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentCirculars(auth);
  return sanitizeAgentPayload(result, auth.role);
}
async function getStudentActivityTool(auth: AuthContext): Promise<unknown> {
  const { getStudentActivity } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentActivity(auth);
  return sanitizeAgentPayload(result, auth.role);
}
async function getStudentCalendarTool(auth: AuthContext): Promise<unknown> {
  const { getStudentCalendar } = await import("@/lib/agent/tools/student/read-tools");
  const result = await getStudentCalendar(auth);
  return sanitizeAgentPayload(result, auth.role);
}

// ── Principal Role Intelligence ────────────────────────────────────────
// Institution-scoped reads + confirmation-bound prepares. The role gate is
// canInvokeAgentTool (PRINCIPAL_READ_ROLES / PRINCIPAL_PREPARE_ROLES); the
// handlers re-assert the executive role themselves (defense in depth).

async function getPrincipalContextTool(auth: AuthContext): Promise<unknown> {
  const { getPrincipalContext } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalContext(auth), auth.role);
}
async function getPrincipalDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getPrincipalDashboard } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalDashboard(auth), auth.role);
}
async function getPrincipalPendingApprovalsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getPrincipalPendingApprovals } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalPendingApprovals(auth, args), auth.role);
}
async function getPrincipalEscalationsTool(auth: AuthContext): Promise<unknown> {
  const { getPrincipalEscalations } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalEscalations(auth), auth.role);
}
async function getPrincipalDelegationsTool(auth: AuthContext): Promise<unknown> {
  const { getPrincipalDelegations } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalDelegations(auth), auth.role);
}
async function getPrincipalGovernanceTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getPrincipalGovernance } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalGovernance(auth, args), auth.role);
}
async function getPrincipalEmergencyStatusTool(auth: AuthContext): Promise<unknown> {
  const { getPrincipalEmergencyStatus } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalEmergencyStatus(auth), auth.role);
}
async function getPrincipalAcademicStatusTool(auth: AuthContext): Promise<unknown> {
  const { getPrincipalAcademicStatus } = await import("@/lib/agent/tools/principal/read-tools");
  return sanitizeAgentPayload(await getPrincipalAcademicStatus(auth), auth.role);
}
async function preparePrincipalCircularDecisionTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { preparePrincipalCircularDecision } = await import("@/lib/agent/tools/principal/prepare-tools");
  return sanitizeAgentPayload(await preparePrincipalCircularDecision(auth, args), auth.role);
}
async function preparePrincipalPolicyPublicationTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { preparePrincipalPolicyPublication } = await import("@/lib/agent/tools/principal/prepare-tools");
  return sanitizeAgentPayload(await preparePrincipalPolicyPublication(auth, args), auth.role);
}
async function preparePrincipalEscalationResponseTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { preparePrincipalEscalationResponse } = await import("@/lib/agent/tools/principal/prepare-tools");
  return sanitizeAgentPayload(await preparePrincipalEscalationResponse(auth, args), auth.role);
}
async function preparePrincipalDelegationTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { preparePrincipalDelegation } = await import("@/lib/agent/tools/principal/prepare-tools");
  return sanitizeAgentPayload(await preparePrincipalDelegation(auth, args), auth.role);
}
async function preparePrincipalLockdownTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { preparePrincipalLockdown } = await import("@/lib/agent/tools/principal/prepare-tools");
  return sanitizeAgentPayload(await preparePrincipalLockdown(auth, args), auth.role);
}

// ── Vice Principal Role Intelligence ───────────────────────────────────

async function getVpContextTool(auth: AuthContext): Promise<unknown> {
  const { getVpContext } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpContext(auth), auth.role);
}
async function getVpDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getVpDashboard } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpDashboard(auth), auth.role);
}
async function getVpAcademicsTool(auth: AuthContext): Promise<unknown> {
  const { getVpAcademics } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpAcademics(auth), auth.role);
}
async function getVpPendingApprovalsTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getVpPendingApprovals } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpPendingApprovals(auth, args), auth.role);
}
async function getVpBridgeTool(auth: AuthContext): Promise<unknown> {
  const { getVpBridge } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpBridge(auth), auth.role);
}
async function getVpExamAccessTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getVpExamAccess } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpExamAccess(auth, args), auth.role);
}
async function getVpClassIssuesTool(auth: AuthContext): Promise<unknown> {
  const { getVpClassIssues } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpClassIssues(auth), auth.role);
}
async function getVpHostelSummaryTool(auth: AuthContext): Promise<unknown> {
  const { getVpHostelSummary } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpHostelSummary(auth), auth.role);
}
async function getVpHistoryTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { getVpHistory } = await import("@/lib/agent/tools/vice-principal/read-tools");
  return sanitizeAgentPayload(await getVpHistory(auth, args), auth.role);
}
async function prepareVpEscalationTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareVpEscalation } = await import("@/lib/agent/tools/vice-principal/prepare-tools");
  return sanitizeAgentPayload(await prepareVpEscalation(auth, args), auth.role);
}
async function prepareVpCircularDecisionTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareVpCircularDecision } = await import("@/lib/agent/tools/vice-principal/prepare-tools");
  return sanitizeAgentPayload(await prepareVpCircularDecision(auth, args), auth.role);
}
async function prepareVpDeadlineChangeTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareVpDeadlineChange } = await import("@/lib/agent/tools/vice-principal/prepare-tools");
  return sanitizeAgentPayload(await prepareVpDeadlineChange(auth, args), auth.role);
}
async function prepareVpExamAccessDecisionTool(auth: AuthContext, args: Record<string, unknown>): Promise<unknown> {
  const { prepareVpExamAccessDecision } = await import("@/lib/agent/tools/vice-principal/prepare-tools");
  return sanitizeAgentPayload(await prepareVpExamAccessDecision(auth, args), auth.role);
}

async function getOperatorContextTool(auth: AuthContext): Promise<unknown> {
  const { getOperatorContext } = await import("@/lib/agent/tools/operator/read-tools");
  return sanitizeAgentPayload(await getOperatorContext(auth), auth.role);
}
async function getOperatorDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getOperatorDashboard } = await import("@/lib/agent/tools/operator/read-tools");
  return sanitizeAgentPayload(await getOperatorDashboard(auth), auth.role);
}
async function getOperatorScansTool(auth: AuthContext): Promise<unknown> {
  const { getOperatorScans } = await import("@/lib/agent/tools/operator/read-tools");
  return sanitizeAgentPayload(await getOperatorScans(auth), auth.role);
}
async function getOperatorStatsTool(auth: AuthContext): Promise<unknown> {
  const { getOperatorStats } = await import("@/lib/agent/tools/operator/read-tools");
  return sanitizeAgentPayload(await getOperatorStats(auth), auth.role);
}
async function getOperatorPendingTool(auth: AuthContext): Promise<unknown> {
  const { getOperatorPending } = await import("@/lib/agent/tools/operator/read-tools");
  return sanitizeAgentPayload(await getOperatorPending(auth), auth.role);
}
async function getSupervisorContextTool(auth: AuthContext): Promise<unknown> {
  const { getSupervisorContext } = await import("@/lib/agent/tools/supervisor/read-tools");
  return sanitizeAgentPayload(await getSupervisorContext(auth), auth.role);
}
async function getSupervisorDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getSupervisorDashboard } = await import("@/lib/agent/tools/supervisor/read-tools");
  return sanitizeAgentPayload(await getSupervisorDashboard(auth), auth.role);
}
async function getSupervisorPendingTool(auth: AuthContext): Promise<unknown> {
  const { getSupervisorPending } = await import("@/lib/agent/tools/supervisor/read-tools");
  return sanitizeAgentPayload(await getSupervisorPending(auth), auth.role);
}
async function getSupervisorEscalationsTool(auth: AuthContext): Promise<unknown> {
  const { getSupervisorEscalations } = await import("@/lib/agent/tools/supervisor/read-tools");
  return sanitizeAgentPayload(await getSupervisorEscalations(auth), auth.role);
}
async function getSupervisorTeamTool(auth: AuthContext): Promise<unknown> {
  const { getSupervisorTeam } = await import("@/lib/agent/tools/supervisor/read-tools");
  return sanitizeAgentPayload(await getSupervisorTeam(auth), auth.role);
}
async function getSysadminContextTool(auth: AuthContext): Promise<unknown> {
  const { getSysadminContext } = await import("@/lib/agent/tools/sysadmin/read-tools");
  return sanitizeAgentPayload(await getSysadminContext(auth), auth.role);
}
async function getSysadminDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getSysadminDashboard } = await import("@/lib/agent/tools/sysadmin/read-tools");
  return sanitizeAgentPayload(await getSysadminDashboard(auth), auth.role);
}
async function getSysadminPendingTool(auth: AuthContext): Promise<unknown> {
  const { getSysadminPending } = await import("@/lib/agent/tools/sysadmin/read-tools");
  return sanitizeAgentPayload(await getSysadminPending(auth), auth.role);
}
async function getSysadminAuditTool(auth: AuthContext): Promise<unknown> {
  const { getSysadminAudit } = await import("@/lib/agent/tools/sysadmin/read-tools");
  return sanitizeAgentPayload(await getSysadminAudit(auth), auth.role);
}

export async function executeAgentTool(
  auth: AuthContext,
  tool: AgentToolName,
  args: Record<string, unknown> = {},
): Promise<AgentToolResult> {
  if (!canInvokeAgentTool(auth.role, tool)) {
    return {
      tool,
      ok: false,
      data: { error: "FORBIDDEN", message: `Role ${auth.role} is not permitted to invoke ${tool}.` },
    };
  }

  switch (tool) {
    case "get_pending_items":
      return { tool, ok: true, data: await getPendingItems(auth) };
    case "get_unnoted_circulars":
      return { tool, ok: true, data: await getUnnotedCirculars(auth) };
    case "explain_workflow_status":
      return {
        tool,
        ok: true,
        data: await explainWorkflowStatus(auth, typeof args.target_ref === "string" ? args.target_ref : undefined),
      };
    case "draft_action": {
      const actionType = (args.action_type as DraftActionCard["action_type"]) ?? "circular_noted";
      const targetRef = typeof args.target_ref === "string" ? args.target_ref : "pending";
      const draft = buildDraftAction(auth, {
        action_type: actionType,
        target_ref: targetRef,
        title: typeof args.title === "string" ? args.title : undefined,
        summary: typeof args.summary === "string" ? args.summary : undefined,
        payload: (args.payload as Record<string, unknown>) ?? {},
      });
      return { tool, ok: true, data: draft, draft };
    }
    case "get_faculty_context":
      return { tool, ok: true, data: await getFacultyContext(auth) };
    case "get_faculty_missions":
      return { tool, ok: true, data: await getFacultyMissions(auth, args) };
    case "get_pending_actions":
      return { tool, ok: true, data: await getPendingActions(auth) };
    case "get_scheduled_sessions":
      return { tool, ok: true, data: await getScheduledSessions(auth) };
    case "get_change_set":
      return { tool, ok: true, data: await getChangeSet(auth, args) };
    case "prepare_attendance":
      return { tool, ok: true, data: await prepareAttendance(auth, args) };
    case "prepare_marks":
      return { tool, ok: true, data: await prepareMarks(auth, args) };
    // Faculty Role Intelligence (READ-ONLY)
    case "get_faculty_dashboard":
      return { tool, ok: true, data: await getFacultyDashboardTool(auth) };
    case "get_faculty_assignments":
      return { tool, ok: true, data: await getFacultyAssignmentsTool(auth) };
    case "get_faculty_timetable":
      return { tool, ok: true, data: await getFacultyTimetableTool(auth) };
    case "get_faculty_roster":
      return { tool, ok: true, data: await getFacultyRosterTool(auth, args) };
    case "get_faculty_attendance":
      return { tool, ok: true, data: await getFacultyAttendanceTool(auth, args) };
    case "get_faculty_marks":
      return { tool, ok: true, data: await getFacultyMarksTool(auth, args) };
    case "get_faculty_mentees":
      return { tool, ok: true, data: await getFacultyMenteesTool(auth) };
    case "get_faculty_class_session_status":
      return { tool, ok: true, data: await getFacultyClassSessionStatusTool(auth) };
    case "get_faculty_study_materials":
      return { tool, ok: true, data: await getFacultyStudyMaterialsTool(auth) };
    case "get_faculty_circulars":
      return { tool, ok: true, data: await getFacultyCircularsTool(auth) };
    case "get_faculty_announcements":
      return { tool, ok: true, data: await getFacultyAnnouncementsTool(auth) };
    case "get_faculty_support_tickets":
      return { tool, ok: true, data: await getFacultySupportTicketsTool(auth) };
    case "get_faculty_ai_missions":
      return { tool, ok: true, data: await getFacultyAiMissionsTool(auth, args) };
    case "get_faculty_student_academic_history":
      return { tool, ok: true, data: await getFacultyStudentAcademicHistoryTool(auth, args) };
    case "get_faculty_attendance_disputes":
      return { tool, ok: true, data: await getFacultyAttendanceDisputesTool(auth, args) };
    case "get_faculty_internal_exam_proposals":
      return { tool, ok: true, data: await getFacultyInternalExamProposalsTool(auth, args) };
    case "get_faculty_assignment_grading_progress":
      return { tool, ok: true, data: await getFacultyAssignmentGradingProgressTool(auth, args) };
    case "get_faculty_mentee_pending_actions":
      return { tool, ok: true, data: await getFacultyMenteePendingActionsTool(auth, args) };
    case "get_faculty_class_reviews":
      return { tool, ok: true, data: await getFacultyClassReviewsTool(auth, args) };
    case "get_faculty_campus_feed":
      return { tool, ok: true, data: await getFacultyCampusFeedTool(auth, args) };
    case "get_faculty_calendar_events":
      return { tool, ok: true, data: await getFacultyCalendarEventsTool(auth, args) };
    case "get_faculty_subject_details":
      return { tool, ok: true, data: await getFacultySubjectDetailsTool(auth, args) };
    case "get_faculty_permission_tickets":
      return { tool, ok: true, data: await getFacultyPermissionTicketsTool(auth, args) };
    // HOD Role Intelligence (READ-ONLY)
    case "get_hod_context":
      return { tool, ok: true, data: await getHodContextTool(auth) };
    case "get_hod_dashboard":
      return { tool, ok: true, data: await getHodDashboardTool(auth, args) };
    case "get_hod_faculty":
      return { tool, ok: true, data: await getHodFacultyTool(auth, args) };
    case "get_hod_contents":
      return { tool, ok: true, data: await getHodContentsTool(auth, args) };
    case "get_hod_schedule":
      return { tool, ok: true, data: await getHodScheduleTool(auth, args) };
    case "get_hod_pulse":
      return { tool, ok: true, data: await getHodPulseTool(auth, args) };
    case "get_hod_students":
      return { tool, ok: true, data: await getHodStudentsTool(auth, args) };
    case "get_hod_classes":
      return { tool, ok: true, data: await getHodClassesTool(auth, args) };
    case "get_hod_approvals":
      return { tool, ok: true, data: await getHodApprovalsTool(auth, args) };
    case "get_hod_academic_status":
      return { tool, ok: true, data: await getHodAcademicStatusTool(auth) };
    case "get_hod_attendance_corrections":
      return { tool, ok: true, data: await getHodAttendanceCorrectionsTool(auth) };
    case "get_hod_exam_reviews":
      return { tool, ok: true, data: await getHodExamReviewsTool(auth) };
    case "get_hod_flexible_classes":
      return { tool, ok: true, data: await getHodFlexibleClassesTool(auth) };
    case "get_hod_oie_bridge":
      return { tool, ok: true, data: await getHodOieBridgeTool(auth) };
    case "get_hod_responsibilities":
      return { tool, ok: true, data: await getHodResponsibilitiesTool(auth) };
    // Staff tools
    case "get_staff_context":
      return { tool, ok: true, data: await getStaffContext(auth) };
    case "get_staff_responsibility_summary":
      return { tool, ok: true, data: await getStaffResponsibilitySummary(auth, args) };
    case "prepare_staff_attendance":
      return { tool, ok: true, data: await prepareStaffAttendanceMission(auth, args) };
    case "prepare_staff_duty_action":
      return { tool, ok: true, data: await prepareStaffDutyMission(auth, args) };
    case "prepare_staff_request":
      return { tool, ok: true, data: await prepareStaffRequestMission(auth, args) };
    case "prepare_staff_request_action":
      return { tool, ok: true, data: await prepareStaffRequestActionMission(auth, args) };
    case "prepare_staff_circular_ack":
      return { tool, ok: true, data: await prepareStaffCircularAckMission(auth, args) };
    case "prepare_staff_circular_noted":
      return { tool, ok: true, data: await prepareStaffCircularNotedMission(auth, args) };
    case "prepare_staff_profile_update":
      return { tool, ok: true, data: await prepareStaffProfileUpdateMission(auth, args) };
    case "prepare_staff_notification_read":
      return { tool, ok: true, data: await prepareStaffNotificationReadMission(auth, args) };
    case "prepare_staff_meal_review":
      return { tool, ok: true, data: await prepareStaffMealReviewMission(auth, args) };
    case "prepare_staff_interest_poll_vote":
      return { tool, ok: true, data: await prepareStaffInterestPollVoteMission(auth, args) };
    case "prepare_staff_menu_item_interest":
      return { tool, ok: true, data: await prepareStaffMenuItemInterestMission(auth, args) };
    case "prepare_staff_support_ticket":
      return { tool, ok: true, data: await prepareStaffSupportTicketMission(auth, args) };
    case "prepare_staff_support_comment":
      return { tool, ok: true, data: await prepareStaffSupportCommentMission(auth, args) };
    case "prepare_staff_announcement_dismissal":
      return { tool, ok: true, data: await prepareStaffAnnouncementDismissalMission(auth, args) };
    case "prepare_staff_campus_assistant":
      return { tool, ok: true, data: await prepareStaffCampusAssistantMission(auth, args) };
    case "prepare_staff_role_request":
      return { tool, ok: true, data: await prepareStaffRoleRequestMission(auth, args) };
    // Student Role Intelligence (READ-ONLY)
    case "get_student_context":
      return { tool, ok: true, data: await getStudentContextTool(auth) };
    case "get_student_dashboard":
      return { tool, ok: true, data: await getStudentDashboardTool(auth) };
    case "get_student_academics":
      return { tool, ok: true, data: await getStudentAcademicsTool(auth) };
    case "get_student_attendance":
      return { tool, ok: true, data: await getStudentAttendanceTool(auth, args) };
    case "get_student_timetable":
      return { tool, ok: true, data: await getStudentTimetableTool(auth) };
    case "get_student_exams":
      return { tool, ok: true, data: await getStudentExamsTool(auth) };
    case "get_student_fees":
      return { tool, ok: true, data: await getStudentFeesTool(auth) };
    case "get_student_hostel":
      return { tool, ok: true, data: await getStudentHostelTool(auth) };
    case "get_student_mess":
      return { tool, ok: true, data: await getStudentMessTool(auth) };
    case "get_student_complaints":
      return { tool, ok: true, data: await getStudentComplaintsTool(auth) };
    case "get_student_safety":
      return { tool, ok: true, data: await getStudentSafetyTool(auth) };
    case "get_student_notifications":
      return { tool, ok: true, data: await getStudentNotificationsTool(auth) };
    case "get_student_services":
      return { tool, ok: true, data: await getStudentServicesTool(auth) };
    case "get_student_pending":
      return { tool, ok: true, data: await getStudentPendingTool(auth) };
    case "get_student_briefing":
      return { tool, ok: true, data: await getStudentBriefingTool(auth) };
    case "get_student_achievements":
      return { tool, ok: true, data: await getStudentAchievementsTool(auth) };
    case "get_student_circulars":
      return { tool, ok: true, data: await getStudentCircularsTool(auth) };
    case "get_student_activity":
      return { tool, ok: true, data: await getStudentActivityTool(auth) };
    case "get_student_calendar":
      return { tool, ok: true, data: await getStudentCalendarTool(auth) };
    // Operator Role Intelligence (READ-ONLY)
    case "get_operator_context":
      return { tool, ok: true, data: await getOperatorContextTool(auth) };
    case "get_operator_dashboard":
      return { tool, ok: true, data: await getOperatorDashboardTool(auth) };
    case "get_operator_scans":
      return { tool, ok: true, data: await getOperatorScansTool(auth) };
    case "get_operator_stats":
      return { tool, ok: true, data: await getOperatorStatsTool(auth) };
    case "get_operator_pending":
      return { tool, ok: true, data: await getOperatorPendingTool(auth) };
    // Supervisor Role Intelligence (READ-ONLY)
    case "get_supervisor_context":
      return { tool, ok: true, data: await getSupervisorContextTool(auth) };
    case "get_supervisor_dashboard":
      return { tool, ok: true, data: await getSupervisorDashboardTool(auth) };
    case "get_supervisor_pending":
      return { tool, ok: true, data: await getSupervisorPendingTool(auth) };
    case "get_supervisor_escalations":
      return { tool, ok: true, data: await getSupervisorEscalationsTool(auth) };
    case "get_supervisor_team":
      return { tool, ok: true, data: await getSupervisorTeamTool(auth) };
    // Sysadmin Role Intelligence (READ-ONLY)
    case "get_sysadmin_context":
      return { tool, ok: true, data: await getSysadminContextTool(auth) };
    case "get_sysadmin_dashboard":
      return { tool, ok: true, data: await getSysadminDashboardTool(auth) };
    case "get_sysadmin_pending":
      return { tool, ok: true, data: await getSysadminPendingTool(auth) };
    case "get_sysadmin_audit":
      return { tool, ok: true, data: await getSysadminAuditTool(auth) };
    // Principal Role Intelligence
    case "get_principal_context":
      return { tool, ok: true, data: await getPrincipalContextTool(auth) };
    case "get_principal_dashboard":
      return { tool, ok: true, data: await getPrincipalDashboardTool(auth) };
    case "get_principal_pending_approvals":
      return { tool, ok: true, data: await getPrincipalPendingApprovalsTool(auth, args) };
    case "get_principal_escalations":
      return { tool, ok: true, data: await getPrincipalEscalationsTool(auth) };
    case "get_principal_delegations":
      return { tool, ok: true, data: await getPrincipalDelegationsTool(auth) };
    case "get_principal_governance":
      return { tool, ok: true, data: await getPrincipalGovernanceTool(auth, args) };
    case "get_principal_emergency_status":
      return { tool, ok: true, data: await getPrincipalEmergencyStatusTool(auth) };
    case "get_principal_academic_status":
      return { tool, ok: true, data: await getPrincipalAcademicStatusTool(auth) };
    case "prepare_principal_circular_decision": {
      const out = (await preparePrincipalCircularDecisionTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    case "prepare_principal_policy_publication": {
      const out = (await preparePrincipalPolicyPublicationTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    case "prepare_principal_escalation_response": {
      const out = (await preparePrincipalEscalationResponseTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    case "prepare_principal_delegation": {
      const out = (await preparePrincipalDelegationTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    case "prepare_principal_lockdown": {
      const out = (await preparePrincipalLockdownTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    // Vice Principal Role Intelligence
    case "get_vp_context":
      return { tool, ok: true, data: await getVpContextTool(auth) };
    case "get_vp_dashboard":
      return { tool, ok: true, data: await getVpDashboardTool(auth) };
    case "get_vp_academics":
      return { tool, ok: true, data: await getVpAcademicsTool(auth) };
    case "get_vp_pending_approvals":
      return { tool, ok: true, data: await getVpPendingApprovalsTool(auth, args) };
    case "get_vp_bridge":
      return { tool, ok: true, data: await getVpBridgeTool(auth) };
    case "get_vp_exam_access":
      return { tool, ok: true, data: await getVpExamAccessTool(auth, args) };
    case "get_vp_class_issues":
      return { tool, ok: true, data: await getVpClassIssuesTool(auth) };
    case "get_vp_hostel_summary":
      return { tool, ok: true, data: await getVpHostelSummaryTool(auth) };
    case "get_vp_history":
      return { tool, ok: true, data: await getVpHistoryTool(auth, args) };
    case "prepare_vp_escalation": {
      const out = (await prepareVpEscalationTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    case "prepare_vp_circular_decision": {
      const out = (await prepareVpCircularDecisionTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    case "prepare_vp_deadline_change": {
      const out = (await prepareVpDeadlineChangeTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
    case "prepare_vp_exam_access_decision": {
      const out = (await prepareVpExamAccessDecisionTool(auth, args)) as {
        ok: boolean; draft?: DraftActionCard; reason?: string; message?: string;
      };
      return { tool, ok: true, data: out, draft: out.ok && out.draft ? out.draft : undefined };
    }
  }
}

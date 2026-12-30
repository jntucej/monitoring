import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { sanitizeAgentPayload } from "./redactor";
import { canInvokeAgentTool, type AgentToolIdentity } from "../../../model-runtime/permission-engine";
import type { FacultyMissionStatus } from "@/lib/faculty/types";
import {
  resolveResourceScope,
  assertScopeAllows,
  claimsFromArgs,
  postgresScopeReader,
} from "./scope-resolver";
import {
  isCapabilityGovernanceAllowed,
  getGovernanceConfig,
} from "./governance-config";
import { resolveIndividualPolicy } from "./individual-policy";

/**
 * Enforce resource scope at the gateway. Returns a denial result when the
 * caller's resource claims fall outside the server-resolved scope, or null when
 * execution may proceed (no claims, or all claims in scope). Fail closed: any
 * resolver failure is a denial.
 *
 * Lazy-import avoided by a top-level import of scope-resolver (no cycle:
 * scope-resolver imports only @/lib/postgres).
 */
async function enforceResourceScope(
  auth: AuthContext,
  tool: AgentToolName,
  args: Record<string, unknown>,
): Promise<AgentToolResult | null> {
  const claims = claimsFromArgs(args);
  if (claims.length === 0) return null; // self-scoped tool; no resource claim to check

  let scope;
  try {
    scope = await resolveResourceScope({ userId: auth.userId, role: auth.role }, postgresScopeReader);
  } catch {
    return {
      tool,
      ok: false,
      data: { error: "SCOPE_DENIED", message: "Resource scope could not be resolved." },
    };
  }

  for (const claim of claims) {
    const decision = assertScopeAllows(scope, claim);
    if (!decision.allowed) {
      return {
        tool,
        ok: false,
        data: { error: "SCOPE_DENIED", message: `Resource ${claim.kind}:${claim.id} is outside the caller's authorized scope.` },
      };
    }
  }
  return null;
}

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
  const { getChangeSetForOwner } = await import("@/lib/faculty/changeset");
  const changeSetId = typeof args.change_set_id === "string" ? args.change_set_id : undefined;
  if (!changeSetId) {
    return { error: "MISSING_CHANGE_SET_ID" };
  }
  // Ownership-scoped: a caller may only read a change-set that belongs to one
  // of their own missions. Prevents an IDOR where any agent-read role could
  // read any faculty member's change-set by guessing its UUID.
  const cs = await getChangeSetForOwner({ changeSetId, ownerId: auth.userId });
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

async function getDeanContextTool(auth: AuthContext): Promise<unknown> {
  const { getDeanContext } = await import("@/lib/agent/tools/dean/read-tools");
  return sanitizeAgentPayload(await getDeanContext(auth), auth.role);
}
async function getDeanDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getDeanDashboard } = await import("@/lib/agent/tools/dean/read-tools");
  return sanitizeAgentPayload(await getDeanDashboard(auth), auth.role);
}
async function getDeanPendingTool(auth: AuthContext): Promise<unknown> {
  const { getDeanPending } = await import("@/lib/agent/tools/dean/read-tools");
  return sanitizeAgentPayload(await getDeanPending(auth), auth.role);
}
async function getGuardianContextTool(auth: AuthContext): Promise<unknown> {
  const { getGuardianContext } = await import("@/lib/agent/tools/guardian/read-tools");
  return sanitizeAgentPayload(await getGuardianContext(auth), auth.role);
}
async function getGuardianDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getGuardianDashboard } = await import("@/lib/agent/tools/guardian/read-tools");
  return sanitizeAgentPayload(await getGuardianDashboard(auth), auth.role);
}
async function getGuardianPendingTool(auth: AuthContext): Promise<unknown> {
  const { getGuardianPending } = await import("@/lib/agent/tools/guardian/read-tools");
  return sanitizeAgentPayload(await getGuardianPending(auth), auth.role);
}
async function getParentContextTool(auth: AuthContext): Promise<unknown> {
  const { getParentContext } = await import("@/lib/agent/tools/parent/read-tools");
  return sanitizeAgentPayload(await getParentContext(auth), auth.role);
}
async function getParentDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getParentDashboard } = await import("@/lib/agent/tools/parent/read-tools");
  return sanitizeAgentPayload(await getParentDashboard(auth), auth.role);
}
async function getParentPendingTool(auth: AuthContext): Promise<unknown> {
  const { getParentPending } = await import("@/lib/agent/tools/parent/read-tools");
  return sanitizeAgentPayload(await getParentPending(auth), auth.role);
}
async function getLearnerContextTool(auth: AuthContext): Promise<unknown> {
  const { getLearnerContext } = await import("@/lib/agent/tools/learner/read-tools");
  return sanitizeAgentPayload(await getLearnerContext(auth), auth.role);
}
async function getLearnerDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getLearnerDashboard } = await import("@/lib/agent/tools/learner/read-tools");
  return sanitizeAgentPayload(await getLearnerDashboard(auth), auth.role);
}
async function getLearnerPendingTool(auth: AuthContext): Promise<unknown> {
  const { getLearnerPending } = await import("@/lib/agent/tools/learner/read-tools");
  return sanitizeAgentPayload(await getLearnerPending(auth), auth.role);
}
async function getVisitorContextTool(auth: AuthContext): Promise<unknown> {
  const { getVisitorContext } = await import("@/lib/agent/tools/visitor/read-tools");
  return sanitizeAgentPayload(await getVisitorContext(auth), auth.role);
}
async function getVisitorDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getVisitorDashboard } = await import("@/lib/agent/tools/visitor/read-tools");
  return sanitizeAgentPayload(await getVisitorDashboard(auth), auth.role);
}
async function getVisitorPendingTool(auth: AuthContext): Promise<unknown> {
  const { getVisitorPending } = await import("@/lib/agent/tools/visitor/read-tools");
  return sanitizeAgentPayload(await getVisitorPending(auth), auth.role);
}
async function getCaretakerContextTool(auth: AuthContext): Promise<unknown> {
  const { getCaretakerContext } = await import("@/lib/agent/tools/caretaker/read-tools");
  return sanitizeAgentPayload(await getCaretakerContext(auth), auth.role);
}
async function getCaretakerDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getCaretakerDashboard } = await import("@/lib/agent/tools/caretaker/read-tools");
  return sanitizeAgentPayload(await getCaretakerDashboard(auth), auth.role);
}
async function getCaretakerPendingTool(auth: AuthContext): Promise<unknown> {
  const { getCaretakerPending } = await import("@/lib/agent/tools/caretaker/read-tools");
  return sanitizeAgentPayload(await getCaretakerPending(auth), auth.role);
}
async function getDeputyWardenContextTool(auth: AuthContext): Promise<unknown> {
  const { getDeputyWardenContext } = await import("@/lib/agent/tools/deputy_warden/read-tools");
  return sanitizeAgentPayload(await getDeputyWardenContext(auth), auth.role);
}
async function getDeputyWardenDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getDeputyWardenDashboard } = await import("@/lib/agent/tools/deputy_warden/read-tools");
  return sanitizeAgentPayload(await getDeputyWardenDashboard(auth), auth.role);
}
async function getDeputyWardenPendingTool(auth: AuthContext): Promise<unknown> {
  const { getDeputyWardenPending } = await import("@/lib/agent/tools/deputy_warden/read-tools");
  return sanitizeAgentPayload(await getDeputyWardenPending(auth), auth.role);
}
async function getHostelManagerContextTool(auth: AuthContext): Promise<unknown> {
  const { getHostelManagerContext } = await import("@/lib/agent/tools/hostel_manager/read-tools");
  return sanitizeAgentPayload(await getHostelManagerContext(auth), auth.role);
}
async function getHostelManagerDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getHostelManagerDashboard } = await import("@/lib/agent/tools/hostel_manager/read-tools");
  return sanitizeAgentPayload(await getHostelManagerDashboard(auth), auth.role);
}
async function getHostelManagerPendingTool(auth: AuthContext): Promise<unknown> {
  const { getHostelManagerPending } = await import("@/lib/agent/tools/hostel_manager/read-tools");
  return sanitizeAgentPayload(await getHostelManagerPending(auth), auth.role);
}
async function getChiefWardenContextTool(auth: AuthContext): Promise<unknown> {
  const { getChiefWardenContext } = await import("@/lib/agent/tools/chief_warden/read-tools");
  return sanitizeAgentPayload(await getChiefWardenContext(auth), auth.role);
}
async function getChiefWardenDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getChiefWardenDashboard } = await import("@/lib/agent/tools/chief_warden/read-tools");
  return sanitizeAgentPayload(await getChiefWardenDashboard(auth), auth.role);
}
async function getChiefWardenPendingTool(auth: AuthContext): Promise<unknown> {
  const { getChiefWardenPending } = await import("@/lib/agent/tools/chief_warden/read-tools");
  return sanitizeAgentPayload(await getChiefWardenPending(auth), auth.role);
}
async function getExamBranchContextTool(auth: AuthContext): Promise<unknown> {
  const { getExamBranchContext } = await import("@/lib/agent/tools/exam_branch/read-tools");
  return sanitizeAgentPayload(await getExamBranchContext(auth), auth.role);
}
async function getExamBranchDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getExamBranchDashboard } = await import("@/lib/agent/tools/exam_branch/read-tools");
  return sanitizeAgentPayload(await getExamBranchDashboard(auth), auth.role);
}
async function getExamBranchPendingTool(auth: AuthContext): Promise<unknown> {
  const { getExamBranchPending } = await import("@/lib/agent/tools/exam_branch/read-tools");
  return sanitizeAgentPayload(await getExamBranchPending(auth), auth.role);
}
async function getExamSuperintendentContextTool(auth: AuthContext): Promise<unknown> {
  const { getExamSuperintendentContext } = await import("@/lib/agent/tools/exam_superintendent/read-tools");
  return sanitizeAgentPayload(await getExamSuperintendentContext(auth), auth.role);
}
async function getExamSuperintendentDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getExamSuperintendentDashboard } = await import("@/lib/agent/tools/exam_superintendent/read-tools");
  return sanitizeAgentPayload(await getExamSuperintendentDashboard(auth), auth.role);
}
async function getExamSuperintendentPendingTool(auth: AuthContext): Promise<unknown> {
  const { getExamSuperintendentPending } = await import("@/lib/agent/tools/exam_superintendent/read-tools");
  return sanitizeAgentPayload(await getExamSuperintendentPending(auth), auth.role);
}
async function getControllerExaminationsContextTool(auth: AuthContext): Promise<unknown> {
  const { getControllerExaminationsContext } = await import("@/lib/agent/tools/controller_examinations/read-tools");
  return sanitizeAgentPayload(await getControllerExaminationsContext(auth), auth.role);
}
async function getControllerExaminationsDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getControllerExaminationsDashboard } = await import("@/lib/agent/tools/controller_examinations/read-tools");
  return sanitizeAgentPayload(await getControllerExaminationsDashboard(auth), auth.role);
}
async function getControllerExaminationsPendingTool(auth: AuthContext): Promise<unknown> {
  const { getControllerExaminationsPending } = await import("@/lib/agent/tools/controller_examinations/read-tools");
  return sanitizeAgentPayload(await getControllerExaminationsPending(auth), auth.role);
}
async function getAddlControllerAcademicContextTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerAcademicContext } = await import("@/lib/agent/tools/addl_controller_academic/read-tools");
  return sanitizeAgentPayload(await getAddlControllerAcademicContext(auth), auth.role);
}
async function getAddlControllerAcademicDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerAcademicDashboard } = await import("@/lib/agent/tools/addl_controller_academic/read-tools");
  return sanitizeAgentPayload(await getAddlControllerAcademicDashboard(auth), auth.role);
}
async function getAddlControllerAcademicPendingTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerAcademicPending } = await import("@/lib/agent/tools/addl_controller_academic/read-tools");
  return sanitizeAgentPayload(await getAddlControllerAcademicPending(auth), auth.role);
}
async function getAddlControllerResultsContextTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerResultsContext } = await import("@/lib/agent/tools/addl_controller_results/read-tools");
  return sanitizeAgentPayload(await getAddlControllerResultsContext(auth), auth.role);
}
async function getAddlControllerResultsDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerResultsDashboard } = await import("@/lib/agent/tools/addl_controller_results/read-tools");
  return sanitizeAgentPayload(await getAddlControllerResultsDashboard(auth), auth.role);
}
async function getAddlControllerResultsPendingTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerResultsPending } = await import("@/lib/agent/tools/addl_controller_results/read-tools");
  return sanitizeAgentPayload(await getAddlControllerResultsPending(auth), auth.role);
}
async function getAddlControllerAutomationContextTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerAutomationContext } = await import("@/lib/agent/tools/addl_controller_automation/read-tools");
  return sanitizeAgentPayload(await getAddlControllerAutomationContext(auth), auth.role);
}
async function getAddlControllerAutomationDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerAutomationDashboard } = await import("@/lib/agent/tools/addl_controller_automation/read-tools");
  return sanitizeAgentPayload(await getAddlControllerAutomationDashboard(auth), auth.role);
}
async function getAddlControllerAutomationPendingTool(auth: AuthContext): Promise<unknown> {
  const { getAddlControllerAutomationPending } = await import("@/lib/agent/tools/addl_controller_automation/read-tools");
  return sanitizeAgentPayload(await getAddlControllerAutomationPending(auth), auth.role);
}
async function getMessInchargeContextTool(auth: AuthContext): Promise<unknown> {
  const { getMessInchargeContext } = await import("@/lib/agent/tools/mess_incharge/read-tools");
  return sanitizeAgentPayload(await getMessInchargeContext(auth), auth.role);
}
async function getMessInchargeDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getMessInchargeDashboard } = await import("@/lib/agent/tools/mess_incharge/read-tools");
  return sanitizeAgentPayload(await getMessInchargeDashboard(auth), auth.role);
}
async function getMessInchargePendingTool(auth: AuthContext): Promise<unknown> {
  const { getMessInchargePending } = await import("@/lib/agent/tools/mess_incharge/read-tools");
  return sanitizeAgentPayload(await getMessInchargePending(auth), auth.role);
}
async function getEmoContextTool(auth: AuthContext): Promise<unknown> {
  const { getEmoContext } = await import("@/lib/agent/tools/emo/read-tools");
  return sanitizeAgentPayload(await getEmoContext(auth), auth.role);
}
async function getEmoDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getEmoDashboard } = await import("@/lib/agent/tools/emo/read-tools");
  return sanitizeAgentPayload(await getEmoDashboard(auth), auth.role);
}
async function getEmoPendingTool(auth: AuthContext): Promise<unknown> {
  const { getEmoPending } = await import("@/lib/agent/tools/emo/read-tools");
  return sanitizeAgentPayload(await getEmoPending(auth), auth.role);
}
async function getOieContextTool(auth: AuthContext): Promise<unknown> {
  const { getOieContext } = await import("@/lib/agent/tools/oie/read-tools");
  return sanitizeAgentPayload(await getOieContext(auth), auth.role);
}
async function getOieDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getOieDashboard } = await import("@/lib/agent/tools/oie/read-tools");
  return sanitizeAgentPayload(await getOieDashboard(auth), auth.role);
}
async function getOiePendingTool(auth: AuthContext): Promise<unknown> {
  const { getOiePending } = await import("@/lib/agent/tools/oie/read-tools");
  return sanitizeAgentPayload(await getOiePending(auth), auth.role);
}
async function getCouncilContextTool(auth: AuthContext): Promise<unknown> {
  const { getCouncilContext } = await import("@/lib/agent/tools/council/read-tools");
  return sanitizeAgentPayload(await getCouncilContext(auth), auth.role);
}
async function getCouncilDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getCouncilDashboard } = await import("@/lib/agent/tools/council/read-tools");
  return sanitizeAgentPayload(await getCouncilDashboard(auth), auth.role);
}
async function getCouncilPendingTool(auth: AuthContext): Promise<unknown> {
  const { getCouncilPending } = await import("@/lib/agent/tools/council/read-tools");
  return sanitizeAgentPayload(await getCouncilPending(auth), auth.role);
}
async function getSenateContextTool(auth: AuthContext): Promise<unknown> {
  const { getSenateContext } = await import("@/lib/agent/tools/senate/read-tools");
  return sanitizeAgentPayload(await getSenateContext(auth), auth.role);
}
async function getSenateDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getSenateDashboard } = await import("@/lib/agent/tools/senate/read-tools");
  return sanitizeAgentPayload(await getSenateDashboard(auth), auth.role);
}
async function getSenatePendingTool(auth: AuthContext): Promise<unknown> {
  const { getSenatePending } = await import("@/lib/agent/tools/senate/read-tools");
  return sanitizeAgentPayload(await getSenatePending(auth), auth.role);
}
async function getBoardOfStudiesContextTool(auth: AuthContext): Promise<unknown> {
  const { getBoardOfStudiesContext } = await import("@/lib/agent/tools/board_of_studies/read-tools");
  return sanitizeAgentPayload(await getBoardOfStudiesContext(auth), auth.role);
}
async function getBoardOfStudiesDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getBoardOfStudiesDashboard } = await import("@/lib/agent/tools/board_of_studies/read-tools");
  return sanitizeAgentPayload(await getBoardOfStudiesDashboard(auth), auth.role);
}
async function getBoardOfStudiesPendingTool(auth: AuthContext): Promise<unknown> {
  const { getBoardOfStudiesPending } = await import("@/lib/agent/tools/board_of_studies/read-tools");
  return sanitizeAgentPayload(await getBoardOfStudiesPending(auth), auth.role);
}
async function getCurricularAdvisoryContextTool(auth: AuthContext): Promise<unknown> {
  const { getCurricularAdvisoryContext } = await import("@/lib/agent/tools/curricular_advisory/read-tools");
  return sanitizeAgentPayload(await getCurricularAdvisoryContext(auth), auth.role);
}
async function getCurricularAdvisoryDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getCurricularAdvisoryDashboard } = await import("@/lib/agent/tools/curricular_advisory/read-tools");
  return sanitizeAgentPayload(await getCurricularAdvisoryDashboard(auth), auth.role);
}
async function getCurricularAdvisoryPendingTool(auth: AuthContext): Promise<unknown> {
  const { getCurricularAdvisoryPending } = await import("@/lib/agent/tools/curricular_advisory/read-tools");
  return sanitizeAgentPayload(await getCurricularAdvisoryPending(auth), auth.role);
}
async function getIqacContextTool(auth: AuthContext): Promise<unknown> {
  const { getIqacContext } = await import("@/lib/agent/tools/iqac/read-tools");
  return sanitizeAgentPayload(await getIqacContext(auth), auth.role);
}
async function getIqacDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getIqacDashboard } = await import("@/lib/agent/tools/iqac/read-tools");
  return sanitizeAgentPayload(await getIqacDashboard(auth), auth.role);
}
async function getIqacPendingTool(auth: AuthContext): Promise<unknown> {
  const { getIqacPending } = await import("@/lib/agent/tools/iqac/read-tools");
  return sanitizeAgentPayload(await getIqacPending(auth), auth.role);
}
async function getAcademicAuditContextTool(auth: AuthContext): Promise<unknown> {
  const { getAcademicAuditContext } = await import("@/lib/agent/tools/academic_audit/read-tools");
  return sanitizeAgentPayload(await getAcademicAuditContext(auth), auth.role);
}
async function getAcademicAuditDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getAcademicAuditDashboard } = await import("@/lib/agent/tools/academic_audit/read-tools");
  return sanitizeAgentPayload(await getAcademicAuditDashboard(auth), auth.role);
}
async function getAcademicAuditPendingTool(auth: AuthContext): Promise<unknown> {
  const { getAcademicAuditPending } = await import("@/lib/agent/tools/academic_audit/read-tools");
  return sanitizeAgentPayload(await getAcademicAuditPending(auth), auth.role);
}
async function getAntiRaggingCommitteeContextTool(auth: AuthContext): Promise<unknown> {
  const { getAntiRaggingCommitteeContext } = await import("@/lib/agent/tools/anti_ragging_committee/read-tools");
  return sanitizeAgentPayload(await getAntiRaggingCommitteeContext(auth), auth.role);
}
async function getAntiRaggingCommitteeDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getAntiRaggingCommitteeDashboard } = await import("@/lib/agent/tools/anti_ragging_committee/read-tools");
  return sanitizeAgentPayload(await getAntiRaggingCommitteeDashboard(auth), auth.role);
}
async function getAntiRaggingCommitteePendingTool(auth: AuthContext): Promise<unknown> {
  const { getAntiRaggingCommitteePending } = await import("@/lib/agent/tools/anti_ragging_committee/read-tools");
  return sanitizeAgentPayload(await getAntiRaggingCommitteePending(auth), auth.role);
}
async function getGrievanceCommitteeContextTool(auth: AuthContext): Promise<unknown> {
  const { getGrievanceCommitteeContext } = await import("@/lib/agent/tools/grievance_committee/read-tools");
  return sanitizeAgentPayload(await getGrievanceCommitteeContext(auth), auth.role);
}
async function getGrievanceCommitteeDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getGrievanceCommitteeDashboard } = await import("@/lib/agent/tools/grievance_committee/read-tools");
  return sanitizeAgentPayload(await getGrievanceCommitteeDashboard(auth), auth.role);
}
async function getGrievanceCommitteePendingTool(auth: AuthContext): Promise<unknown> {
  const { getGrievanceCommitteePending } = await import("@/lib/agent/tools/grievance_committee/read-tools");
  return sanitizeAgentPayload(await getGrievanceCommitteePending(auth), auth.role);
}
async function getTimetableCommitteeContextTool(auth: AuthContext): Promise<unknown> {
  const { getTimetableCommitteeContext } = await import("@/lib/agent/tools/timetable_committee/read-tools");
  return sanitizeAgentPayload(await getTimetableCommitteeContext(auth), auth.role);
}
async function getTimetableCommitteeDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getTimetableCommitteeDashboard } = await import("@/lib/agent/tools/timetable_committee/read-tools");
  return sanitizeAgentPayload(await getTimetableCommitteeDashboard(auth), auth.role);
}
async function getTimetableCommitteePendingTool(auth: AuthContext): Promise<unknown> {
  const { getTimetableCommitteePending } = await import("@/lib/agent/tools/timetable_committee/read-tools");
  return sanitizeAgentPayload(await getTimetableCommitteePending(auth), auth.role);
}
async function getEstateCommitteeContextTool(auth: AuthContext): Promise<unknown> {
  const { getEstateCommitteeContext } = await import("@/lib/agent/tools/estate_committee/read-tools");
  return sanitizeAgentPayload(await getEstateCommitteeContext(auth), auth.role);
}
async function getEstateCommitteeDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getEstateCommitteeDashboard } = await import("@/lib/agent/tools/estate_committee/read-tools");
  return sanitizeAgentPayload(await getEstateCommitteeDashboard(auth), auth.role);
}
async function getEstateCommitteePendingTool(auth: AuthContext): Promise<unknown> {
  const { getEstateCommitteePending } = await import("@/lib/agent/tools/estate_committee/read-tools");
  return sanitizeAgentPayload(await getEstateCommitteePending(auth), auth.role);
}
async function getHostelContextTool(auth: AuthContext): Promise<unknown> {
  const { getHostelContext } = await import("@/lib/agent/tools/hostel/read-tools");
  return sanitizeAgentPayload(await getHostelContext(auth), auth.role);
}
async function getHostelDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getHostelDashboard } = await import("@/lib/agent/tools/hostel/read-tools");
  return sanitizeAgentPayload(await getHostelDashboard(auth), auth.role);
}
async function getHostelPendingTool(auth: AuthContext): Promise<unknown> {
  const { getHostelPending } = await import("@/lib/agent/tools/hostel/read-tools");
  return sanitizeAgentPayload(await getHostelPending(auth), auth.role);
}
async function getWorkerContextTool(auth: AuthContext): Promise<unknown> {
  const { getWorkerContext } = await import("@/lib/agent/tools/worker/read-tools");
  return sanitizeAgentPayload(await getWorkerContext(auth), auth.role);
}
async function getWorkerDashboardTool(auth: AuthContext): Promise<unknown> {
  const { getWorkerDashboard } = await import("@/lib/agent/tools/worker/read-tools");
  return sanitizeAgentPayload(await getWorkerDashboard(auth), auth.role);
}
async function getWorkerPendingTool(auth: AuthContext): Promise<unknown> {
  const { getWorkerPending } = await import("@/lib/agent/tools/worker/read-tools");
  return sanitizeAgentPayload(await getWorkerPending(auth), auth.role);
}

export async function executeAgentTool(
  auth: AuthContext,
  tool: AgentToolName,
  args: Record<string, unknown> = {},
): Promise<AgentToolResult> {
  // ── Access basis: role grant OR a valid individual exception ──────────────
  // The permission engine is authoritative for ROLE grants. A valid, bounded,
  // authorized individual exception is a legitimate second basis (it is the
  // only user-level widening mechanism, and it is audited + expiring).
  // Neither can override the global/institution/lifecycle/account constraints,
  // which are checked below. Without either basis, fail closed.
  const govCfg = getGovernanceConfig();
  // Active-role enforcement (spec §4): the effective role is the user's
  // SELECTED active console role when provided and actually held, otherwise
  // the DB primary role. A multi-role user (e.g. faculty+student) must
  // exercise exactly the role they selected — never a silent merge of both
  // permission sets. The claim is validated against the user's held roles so
  // a fabricated active role fails closed.
  const effectiveRole: string = (() => {
    const held: string[] = Array.isArray(auth.roles) && auth.roles.length > 0 ? auth.roles : [auth.role];
    const claimed = typeof args.activeConsoleRole === "string" && args.activeConsoleRole.length > 0 ? args.activeConsoleRole : null;
    if (claimed && held.includes(claimed)) return claimed;
    return auth.role;
  })();
  const roleGranted = canInvokeAgentTool(effectiveRole, tool);
  let exceptionBasis: { authorizedBy: string } | null = null;
  if (!roleGranted && govCfg.individualSource) {
    const resolved = await resolveIndividualPolicy(auth.userId, govCfg.individualSource);
    if (resolved.failed) {
      return { tool, ok: false, data: { error: "FORBIDDEN", message: "Individual access policy could not be resolved; denying (fail closed)." } };
    }
    const ex = resolved.policy.exceptions.find(
      (e) => e.userId === auth.userId && e.capabilityId === tool && e.authorizedBy && e.until && e.until > new Date().toISOString(),
    );
    exceptionBasis = ex ? { authorizedBy: ex.authorizedBy } : null;
  }
  if (!roleGranted && !exceptionBasis) {
    return {
      tool,
      ok: false,
      data: { error: "FORBIDDEN", message: `Role ${auth.role} is not permitted to invoke ${tool}.` },
    };
  }

  // ── Phase F §10 (H2): individual restriction layer at the EXECUTION
  // boundary. An explicit individual restriction (suspension/revocation)
  // denies even a granted capability, overriding both the role grant and a
  // valid exception. Fail closed on resolution error.
  if (govCfg.individualSource) {
    const resolved = await resolveIndividualPolicy(auth.userId, govCfg.individualSource);
    if (resolved.failed) {
      return { tool, ok: false, data: { error: "FORBIDDEN", message: "Individual access policy could not be resolved; denying (fail closed)." } };
    }
    const restriction = resolved.policy.restrictions.find(
      (r) => r.userId === auth.userId && (!r.capabilityId || r.capabilityId === tool),
    );
    if (restriction) {
      return { tool, ok: false, data: { error: "INDIVIDUAL_DENIED", message: `Access to '${tool}' is individually restricted (${restriction.reason}).` } };
    }
  }

  // ── Phase F §4/§10: governance lifecycle gate (activation-flagged) ──────
  // When governance enforcement is ACTIVE (admin-activated post-review), only
  // capabilities whose governance state is `enabled` may execute — a direct
  // gateway call to a review_required/disabled/rejected/deprecated capability
  // is denied here, independent of any manifest. In compat mode (default,
  // pre-review) this passes and Phase E behavior is preserved.
  if (!isCapabilityGovernanceAllowed(tool)) {
    return {
      tool,
      ok: false,
      data: {
        error: "GOVERNANCE_DENIED",
        message: `Capability '${tool}' is not enabled (governance state: review_required or lower). It cannot be invoked until an administrator approves and enables it.`,
      },
    };
  }

  // ── Execution-time scope enforcement (Phase E follow-up, verifier CRITICAL-1) ──
  // The scope check lives HERE — at the gateway every production route already
  // calls — not only in the (currently unwired) agent-service. A role grant is
  // necessary but not sufficient: the user must also be assigned the specific
  // resource. Resource claims in `args` are UNTRUSTED and validated against the
  // server-resolved scope. Fail closed: any resolver failure denies.
  const scopeDecision = await enforceResourceScope(auth, tool, args);
  if (scopeDecision) return scopeDecision;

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
    }    case "get_dean_context":
      return { tool, ok: true, data: await getDeanContextTool(auth) };
    case "get_dean_dashboard":
      return { tool, ok: true, data: await getDeanDashboardTool(auth) };
    case "get_dean_pending":
      return { tool, ok: true, data: await getDeanPendingTool(auth) };
    case "get_guardian_context":
      return { tool, ok: true, data: await getGuardianContextTool(auth) };
    case "get_guardian_dashboard":
      return { tool, ok: true, data: await getGuardianDashboardTool(auth) };
    case "get_guardian_pending":
      return { tool, ok: true, data: await getGuardianPendingTool(auth) };
    case "get_parent_context":
      return { tool, ok: true, data: await getParentContextTool(auth) };
    case "get_parent_dashboard":
      return { tool, ok: true, data: await getParentDashboardTool(auth) };
    case "get_parent_pending":
      return { tool, ok: true, data: await getParentPendingTool(auth) };
    case "get_learner_context":
      return { tool, ok: true, data: await getLearnerContextTool(auth) };
    case "get_learner_dashboard":
      return { tool, ok: true, data: await getLearnerDashboardTool(auth) };
    case "get_learner_pending":
      return { tool, ok: true, data: await getLearnerPendingTool(auth) };
    case "get_visitor_context":
      return { tool, ok: true, data: await getVisitorContextTool(auth) };
    case "get_visitor_dashboard":
      return { tool, ok: true, data: await getVisitorDashboardTool(auth) };
    case "get_visitor_pending":
      return { tool, ok: true, data: await getVisitorPendingTool(auth) };
    case "get_caretaker_context":
      return { tool, ok: true, data: await getCaretakerContextTool(auth) };
    case "get_caretaker_dashboard":
      return { tool, ok: true, data: await getCaretakerDashboardTool(auth) };
    case "get_caretaker_pending":
      return { tool, ok: true, data: await getCaretakerPendingTool(auth) };
    case "get_deputy_warden_context":
      return { tool, ok: true, data: await getDeputyWardenContextTool(auth) };
    case "get_deputy_warden_dashboard":
      return { tool, ok: true, data: await getDeputyWardenDashboardTool(auth) };
    case "get_deputy_warden_pending":
      return { tool, ok: true, data: await getDeputyWardenPendingTool(auth) };
    case "get_hostel_manager_context":
      return { tool, ok: true, data: await getHostelManagerContextTool(auth) };
    case "get_hostel_manager_dashboard":
      return { tool, ok: true, data: await getHostelManagerDashboardTool(auth) };
    case "get_hostel_manager_pending":
      return { tool, ok: true, data: await getHostelManagerPendingTool(auth) };
    case "get_chief_warden_context":
      return { tool, ok: true, data: await getChiefWardenContextTool(auth) };
    case "get_chief_warden_dashboard":
      return { tool, ok: true, data: await getChiefWardenDashboardTool(auth) };
    case "get_chief_warden_pending":
      return { tool, ok: true, data: await getChiefWardenPendingTool(auth) };
    case "get_exam_branch_context":
      return { tool, ok: true, data: await getExamBranchContextTool(auth) };
    case "get_exam_branch_dashboard":
      return { tool, ok: true, data: await getExamBranchDashboardTool(auth) };
    case "get_exam_branch_pending":
      return { tool, ok: true, data: await getExamBranchPendingTool(auth) };
    case "get_exam_superintendent_context":
      return { tool, ok: true, data: await getExamSuperintendentContextTool(auth) };
    case "get_exam_superintendent_dashboard":
      return { tool, ok: true, data: await getExamSuperintendentDashboardTool(auth) };
    case "get_exam_superintendent_pending":
      return { tool, ok: true, data: await getExamSuperintendentPendingTool(auth) };
    case "get_controller_examinations_context":
      return { tool, ok: true, data: await getControllerExaminationsContextTool(auth) };
    case "get_controller_examinations_dashboard":
      return { tool, ok: true, data: await getControllerExaminationsDashboardTool(auth) };
    case "get_controller_examinations_pending":
      return { tool, ok: true, data: await getControllerExaminationsPendingTool(auth) };
    case "get_addl_controller_academic_context":
      return { tool, ok: true, data: await getAddlControllerAcademicContextTool(auth) };
    case "get_addl_controller_academic_dashboard":
      return { tool, ok: true, data: await getAddlControllerAcademicDashboardTool(auth) };
    case "get_addl_controller_academic_pending":
      return { tool, ok: true, data: await getAddlControllerAcademicPendingTool(auth) };
    case "get_addl_controller_results_context":
      return { tool, ok: true, data: await getAddlControllerResultsContextTool(auth) };
    case "get_addl_controller_results_dashboard":
      return { tool, ok: true, data: await getAddlControllerResultsDashboardTool(auth) };
    case "get_addl_controller_results_pending":
      return { tool, ok: true, data: await getAddlControllerResultsPendingTool(auth) };
    case "get_addl_controller_automation_context":
      return { tool, ok: true, data: await getAddlControllerAutomationContextTool(auth) };
    case "get_addl_controller_automation_dashboard":
      return { tool, ok: true, data: await getAddlControllerAutomationDashboardTool(auth) };
    case "get_addl_controller_automation_pending":
      return { tool, ok: true, data: await getAddlControllerAutomationPendingTool(auth) };
    case "get_mess_incharge_context":
      return { tool, ok: true, data: await getMessInchargeContextTool(auth) };
    case "get_mess_incharge_dashboard":
      return { tool, ok: true, data: await getMessInchargeDashboardTool(auth) };
    case "get_mess_incharge_pending":
      return { tool, ok: true, data: await getMessInchargePendingTool(auth) };
    case "get_emo_context":
      return { tool, ok: true, data: await getEmoContextTool(auth) };
    case "get_emo_dashboard":
      return { tool, ok: true, data: await getEmoDashboardTool(auth) };
    case "get_emo_pending":
      return { tool, ok: true, data: await getEmoPendingTool(auth) };
    case "get_oie_context":
      return { tool, ok: true, data: await getOieContextTool(auth) };
    case "get_oie_dashboard":
      return { tool, ok: true, data: await getOieDashboardTool(auth) };
    case "get_oie_pending":
      return { tool, ok: true, data: await getOiePendingTool(auth) };
    case "get_council_context":
      return { tool, ok: true, data: await getCouncilContextTool(auth) };
    case "get_council_dashboard":
      return { tool, ok: true, data: await getCouncilDashboardTool(auth) };
    case "get_council_pending":
      return { tool, ok: true, data: await getCouncilPendingTool(auth) };
    case "get_senate_context":
      return { tool, ok: true, data: await getSenateContextTool(auth) };
    case "get_senate_dashboard":
      return { tool, ok: true, data: await getSenateDashboardTool(auth) };
    case "get_senate_pending":
      return { tool, ok: true, data: await getSenatePendingTool(auth) };
    case "get_board_of_studies_context":
      return { tool, ok: true, data: await getBoardOfStudiesContextTool(auth) };
    case "get_board_of_studies_dashboard":
      return { tool, ok: true, data: await getBoardOfStudiesDashboardTool(auth) };
    case "get_board_of_studies_pending":
      return { tool, ok: true, data: await getBoardOfStudiesPendingTool(auth) };
    case "get_curricular_advisory_context":
      return { tool, ok: true, data: await getCurricularAdvisoryContextTool(auth) };
    case "get_curricular_advisory_dashboard":
      return { tool, ok: true, data: await getCurricularAdvisoryDashboardTool(auth) };
    case "get_curricular_advisory_pending":
      return { tool, ok: true, data: await getCurricularAdvisoryPendingTool(auth) };
    case "get_iqac_context":
      return { tool, ok: true, data: await getIqacContextTool(auth) };
    case "get_iqac_dashboard":
      return { tool, ok: true, data: await getIqacDashboardTool(auth) };
    case "get_iqac_pending":
      return { tool, ok: true, data: await getIqacPendingTool(auth) };
    case "get_academic_audit_context":
      return { tool, ok: true, data: await getAcademicAuditContextTool(auth) };
    case "get_academic_audit_dashboard":
      return { tool, ok: true, data: await getAcademicAuditDashboardTool(auth) };
    case "get_academic_audit_pending":
      return { tool, ok: true, data: await getAcademicAuditPendingTool(auth) };
    case "get_anti_ragging_committee_context":
      return { tool, ok: true, data: await getAntiRaggingCommitteeContextTool(auth) };
    case "get_anti_ragging_committee_dashboard":
      return { tool, ok: true, data: await getAntiRaggingCommitteeDashboardTool(auth) };
    case "get_anti_ragging_committee_pending":
      return { tool, ok: true, data: await getAntiRaggingCommitteePendingTool(auth) };
    case "get_grievance_committee_context":
      return { tool, ok: true, data: await getGrievanceCommitteeContextTool(auth) };
    case "get_grievance_committee_dashboard":
      return { tool, ok: true, data: await getGrievanceCommitteeDashboardTool(auth) };
    case "get_grievance_committee_pending":
      return { tool, ok: true, data: await getGrievanceCommitteePendingTool(auth) };
    case "get_timetable_committee_context":
      return { tool, ok: true, data: await getTimetableCommitteeContextTool(auth) };
    case "get_timetable_committee_dashboard":
      return { tool, ok: true, data: await getTimetableCommitteeDashboardTool(auth) };
    case "get_timetable_committee_pending":
      return { tool, ok: true, data: await getTimetableCommitteePendingTool(auth) };
    case "get_estate_committee_context":
      return { tool, ok: true, data: await getEstateCommitteeContextTool(auth) };
    case "get_estate_committee_dashboard":
      return { tool, ok: true, data: await getEstateCommitteeDashboardTool(auth) };
    case "get_estate_committee_pending":
      return { tool, ok: true, data: await getEstateCommitteePendingTool(auth) };
    case "get_hostel_context":
      return { tool, ok: true, data: await getHostelContextTool(auth) };
    case "get_hostel_dashboard":
      return { tool, ok: true, data: await getHostelDashboardTool(auth) };
    case "get_hostel_pending":
      return { tool, ok: true, data: await getHostelPendingTool(auth) };
    case "get_worker_context":
      return { tool, ok: true, data: await getWorkerContextTool(auth) };
    case "get_worker_dashboard":
      return { tool, ok: true, data: await getWorkerDashboardTool(auth) };
    case "get_worker_pending":
      return { tool, ok: true, data: await getWorkerPendingTool(auth) };

  }
}

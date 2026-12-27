import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

interface PrepareRequestArgs {
  request_type: "exit_pass" | "leave" | "attendance_correction" | "workplace_change" | "duty_clarification" | "document_submission" | "permission" | "assistance";
  reason: string;
  expected_departure?: string;
  expected_return?: string;
  destination?: string;
  supporting_document_url?: string;
  additional_remarks?: string;
  initialRequest?: string;
}

export async function prepareStaffRequestMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as unknown as PrepareRequestArgs;
  const initialRequest = a.initialRequest ?? `Prepare staff request: ${a.request_type}`;
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "staff_request_create" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });

    const proposedChanges: Record<string, unknown> = {
      request_type: a.request_type,
      reason: a.reason,
      expected_departure: a.expected_departure ?? null,
      expected_return: a.expected_return ?? null,
      destination: a.destination ?? null,
      supporting_document_url: a.supporting_document_url ?? null,
      additional_remarks: a.additional_remarks ?? null,
      reporting_supervisor_id: ctx.reportingSupervisorId,
    };

    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });

    return {
      ok: true,
      mission: {
        missionId: mission.id,
        changeSetId: finalized.changeSetId,
        changeSetVersion: finalized.version,
        changeHash: finalized.changeHash,
        status: "AWAITING_CONFIRMATION",
        operationType: mission.operationType,
        originalRequest: initialRequest,
      },
      context: { reportingSupervisorName: ctx.reportingSupervisorName },
    };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

interface PrepareRequestActionArgs {
  requestId: string;
  action: "approve" | "reject" | "more_info" | "activate" | "complete" | "cancel";
  reason?: string;
  initialRequest?: string;
}

export async function prepareStaffRequestActionMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as unknown as PrepareRequestActionArgs;
  const initialRequest = a.initialRequest ?? `Prepare request action: ${a.action} on ${a.requestId}`;
  try {
    const ctx = await resolveStaffContext(auth);

    // Resolve the request from backend to determine authorization
    const reqRes = await query<{
      id: string; staff_id: string; reporting_supervisor_id: string | null;
      approver_id: string | null; status: string; request_type: string;
    }>(
      `SELECT id, staff_id, reporting_supervisor_id, approver_id, status, request_type
         FROM public.staff_requests WHERE id = $1`,
      [a.requestId],
    );
    if (reqRes.rows.length === 0) {
      return { ok: false, reason: "Request not found." };
    }
    const reqRow = reqRes.rows[0];

    const isSupervisor = reqRow.reporting_supervisor_id === auth.userId;
    const isApprover = reqRow.approver_id === auth.userId;
    // Admin check via auth role
    const isAdmin = auth.role === "admin" || auth.role === "sysadmin";

    if (!isSupervisor && !isApprover && !isAdmin) {
      return { ok: false, reason: "You are not authorized to act on this request." };
    }

    const mission = await createStaffMission({ auth, operationType: "staff_request_action" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });

    const proposedChanges: Record<string, unknown> = {
      requestId: a.requestId,
      action: a.action,
      reason: a.reason ?? null,
      requestStatus: reqRow.status,
      requestType: reqRow.request_type,
      isSupervisor,
      isApprover,
      isAdmin,
    };

    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });

    return {
      ok: true,
      mission: {
        missionId: mission.id,
        changeSetId: finalized.changeSetId,
        changeSetVersion: finalized.version,
        changeHash: finalized.changeHash,
        status: "AWAITING_CONFIRMATION",
        operationType: mission.operationType,
        originalRequest: initialRequest,
      },
      request: reqRow,
    };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
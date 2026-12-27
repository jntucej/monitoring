import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

interface PrepareDutyArgs {
  taskId: string;
  action: "acknowledge" | "start" | "pause" | "resume" | "block" | "unblock" | "submit_for_review" | "cancel";
  reason?: string;
  evidence_urls?: string[];
  completion_description?: string;
  initialRequest?: string;
}

export async function prepareStaffDutyMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as unknown as PrepareDutyArgs;
  const action = a.action ?? "acknowledge";
  const opMap: Record<string, StaffOperationType> = {
    acknowledge: "duty_acknowledge",
    start: "duty_start",
    pause: "duty_pause",
    resume: "duty_resume",
    block: "duty_block",
    unblock: "duty_unblock",
    submit_for_review: "duty_submit_for_review",
    cancel: "duty_cancel",
  };
  const operationType = opMap[action] ?? "duty_acknowledge";
  const initialRequest = a.initialRequest ?? `Prepare duty ${action} for task ${a.taskId}`;

  try {
    const ctx = await resolveStaffContext(auth);
    const task = ctx.assignedDuties.find((d) => d.id === a.taskId || d.taskId === a.taskId);
    if (!task) {
      return { ok: false, reason: "Task not found in your assigned duties." };
    }

    const mission = await createStaffMission({ auth, operationType, originalRequest: initialRequest, assignmentContext: ctx });

    const proposedChanges: Record<string, unknown> = {
      taskId: a.taskId,
      action,
      reason: a.reason ?? null,
      evidence_urls: a.evidence_urls ?? null,
      completion_description: a.completion_description ?? null,
      taskStatus: task.status,
      requiredEvidence: task.requiredEvidence,
    };

    // Validate evidence requirements
    const validation: Record<string, unknown> = { precondition_checked: true };
    if (action === "submit_for_review" && task.requiredEvidence && !(a.evidence_urls && a.evidence_urls.length > 0)) {
      validation.evidence_missing = true;
      return { ok: false, reason: "Required evidence is missing. Upload evidence before submitting for review.", mission: { missionId: mission.id, status: "NEEDS_CORRECTION" } };
    }
    if (action === "submit_for_review" && !a.completion_description) {
      validation.description_missing = true;
    }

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
      task,
    };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
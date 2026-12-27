import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

export async function prepareStaffNotificationReadMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { notificationIds: string[]; initialRequest?: string };
  const initialRequest = a.initialRequest ?? "Prepare mark notifications as read";
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "notification_read" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { notificationIds: a.notificationIds ?? [] };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
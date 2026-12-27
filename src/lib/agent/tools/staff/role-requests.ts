import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

export async function prepareStaffRoleRequestMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { requestedRole: string; justification: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? `Prepare role request: ${a.requestedRole}`;
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "role_request_create" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { requestedRole: a.requestedRole, justification: a.justification };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
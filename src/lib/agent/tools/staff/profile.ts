import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

export async function prepareStaffProfileUpdateMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { phone?: string; email?: string; emergency_contact?: string; notification_channel?: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? "Prepare staff profile update";
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "profile_update" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges: Record<string, unknown> = {};
    if (a.phone !== undefined) proposedChanges.phone = a.phone;
    if (a.email !== undefined) proposedChanges.email = a.email;
    if (a.emergency_contact !== undefined) proposedChanges.emergency_contact = a.emergency_contact;
    if (a.notification_channel !== undefined) proposedChanges.notification_channel = a.notification_channel;
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
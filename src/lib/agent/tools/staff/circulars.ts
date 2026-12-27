import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

export async function prepareStaffCircularAckMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { announcementId: string; acknowledgement_note?: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? `Prepare circular acknowledgement for ${a.announcementId}`;
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "circular_acknowledge" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { announcementId: a.announcementId, acknowledgement_note: a.acknowledgement_note ?? null };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function prepareStaffCircularNotedMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { circularId: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? `Prepare mark circular as noted: ${a.circularId}`;
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "circular_noted" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { circularId: a.circularId };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
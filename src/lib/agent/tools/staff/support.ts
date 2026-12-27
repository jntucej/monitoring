import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

export async function prepareStaffSupportTicketMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { title: string; description: string; category?: string; evidence_urls?: string[]; initialRequest?: string };
  const initialRequest = a.initialRequest ?? "Prepare support ticket";
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "support_ticket_create" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { title: a.title, description: a.description, category: a.category ?? null, evidence_urls: a.evidence_urls ?? [] };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function prepareStaffSupportCommentMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { ticketId: string; comment: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? "Prepare support ticket comment";
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "support_ticket_comment" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { ticketId: a.ticketId, comment: a.comment };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

export async function prepareStaffMealReviewMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { mealId: string; rating?: number; text?: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? "Prepare meal review";
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "mess_meal_review" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { mealId: a.mealId, rating: a.rating ?? null, text: a.text ?? null };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function prepareStaffInterestPollVoteMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { pollId: string; choice: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? "Prepare interest poll vote";
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "mess_interest_poll_vote" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { pollId: a.pollId, choice: a.choice };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export async function prepareStaffMenuItemInterestMission(auth: AuthContext, args: Record<string, unknown>) {
  const a = args as { menuItemId: string; preference: string; initialRequest?: string };
  const initialRequest = a.initialRequest ?? "Prepare menu item interest";
  try {
    const ctx = await resolveStaffContext(auth);
    const mission = await createStaffMission({ auth, operationType: "mess_menu_item_interest" as StaffOperationType, originalRequest: initialRequest, assignmentContext: ctx });
    const proposedChanges = { menuItemId: a.menuItemId, preference: a.preference };
    const finalized = await finalizePreparedMission({ auth, missionId: mission.id, changes: proposedChanges });
    return { ok: true, mission: { missionId: mission.id, changeSetId: finalized.changeSetId, changeSetVersion: finalized.version, changeHash: finalized.changeHash, status: "AWAITING_CONFIRMATION", operationType: mission.operationType, originalRequest: initialRequest } };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
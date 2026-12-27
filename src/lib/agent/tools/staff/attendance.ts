// src/lib/agent/tools/staff/attendance.ts
// Staff attendance preparation tool.
//
// Supports three operations:
//   - check_in: campus entry / workplace transfer / shift start
//   - check_out: campus exit / workplace transfer / shift end
//   - missed_scan: correction request for a missed punch
//
// AI prepares. Staff confirms. CEJOS executes and verifies.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";
import { createStaffMission, finalizePreparedMission } from "@/lib/staff/mission";
import type { StaffOperationType } from "@/lib/staff/types";

interface PrepareAttendanceArgs {
  operation: "check_in" | "check_out" | "missed_scan";
  event_type?: string;
  location_name?: string;
  location_id?: string;
  geo?: { latitude?: number; longitude?: number; accuracy?: number };
  client_event_id?: string;
  photo_url?: string;
  // missed-scan specific
  date?: string;
  claimed_time?: string;
  workplace?: string;
  reason?: string;
  supporting_document_url?: string;
  additional_explanation?: string;
  initialRequest?: string;
}

export async function prepareStaffAttendanceMission(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<{
  ok: boolean;
  mission?: { missionId: string; changeSetId: string | null; changeSetVersion: number; changeHash: string | null; status: string; operationType: string; originalRequest: string };
  context?: Record<string, unknown>;
  reason?: string;
}> {
  const a = args as unknown as PrepareAttendanceArgs;
  const operation = a.operation ?? "check_in";
  const initialRequest = a.initialRequest ?? `Prepare staff attendance: ${operation}`;

  let operationType: StaffOperationType;
  switch (operation) {
    case "check_in": operationType = "attendance_check_in"; break;
    case "check_out": operationType = "attendance_check_out"; break;
    case "missed_scan": operationType = "attendance_missed_scan"; break;
    default: operationType = "attendance_check_in";
  }

  try {
    const ctx = await resolveStaffContext(auth);

    // Validate operation-specific preconditions using actual backend state
    if (operation === "check_out" && !ctx.attendanceState.hasActiveInToday) {
      return { ok: false, reason: "No active IN record found for today. Check-out requires a matching IN." };
    }
    if (operation === "check_in" && ctx.attendanceState.hasActiveInToday) {
      return { ok: false, reason: "An active IN already exists for today. Check-out first or use workplace transfer." };
    }

    const mission = await createStaffMission({
      auth,
      operationType,
      originalRequest: initialRequest,
      assignmentContext: ctx,
    });

    // Build proposed changes from the requested operation
    const proposedChanges: Record<string, unknown> = { operation };
    if (operation === "check_in" || operation === "check_out") {
      proposedChanges.event_type = a.event_type ?? (operation === "check_in" ? "campus_entry" : "campus_exit");
      proposedChanges.location_name = a.location_name ?? "Main Gate";
      if (a.location_id) proposedChanges.location_id = a.location_id;
      if (a.geo) proposedChanges.geo = a.geo;
      if (a.client_event_id) proposedChanges.client_event_id = a.client_event_id;
      if (a.photo_url) proposedChanges.photo_url = a.photo_url;
    } else {
      proposedChanges.date = a.date;
      proposedChanges.event_type = a.event_type;
      proposedChanges.claimed_time = a.claimed_time;
      proposedChanges.workplace = a.workplace;
      proposedChanges.reason = a.reason;
      if (a.supporting_document_url) proposedChanges.supporting_document_url = a.supporting_document_url;
      if (a.additional_explanation) proposedChanges.additional_explanation = a.additional_explanation;
    }

    const finalized = await finalizePreparedMission({
      auth,
      missionId: mission.id,
      changes: proposedChanges,
    });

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
      context: {
        staffName: ctx.staffName,
        attendanceState: ctx.attendanceState,
        workplaceName: ctx.workplaceName,
      },
    };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
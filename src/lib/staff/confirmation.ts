// src/lib/faculty/confirmation.ts
// Faculty confirmation infrastructure.
// Confirmation happens inside the floating agent. Every confirmation binds to
// an immutable change-set version + hash. A notification being opened is NOT
// confirmation. An ordinary conversational instruction is NOT authorization.

import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import { publishNotification } from "@/lib/notifications/bus";
import type { AuthContext } from "@/lib/authContext";
import type { ConfirmationPayload } from "./types";
import { confirmChangeSet, getLatestChangeSet } from "./changeset";
import { linkChangeSetToMission, confirmMission } from "./mission";

export interface ConfirmationRequest {
  missionId: string;
  changeSetId: string;
  changeSetVersion: number;
  changeHash: string;
  staffId: string;
  staffName: string | null;
  ipAddress?: string;
  userAgent?: string;
}

/** Process a faculty confirmation request.
 * Validates the change-set hash, binds faculty identity, transitions mission
 * to CONFIRMED, and returns the confirmation payload for audit.
 */
export async function processStaffConfirmation({
  auth,
  request,
}: {
  auth: AuthContext;
  request: ConfirmationRequest;
}): Promise<{
  ok: boolean;
  payload?: ConfirmationPayload;
  reason?: string;
  changeSetVersion?: number;
}> {
  // 1. Verify the mission exists and is AWAITING_CONFIRMATION for this faculty
  const missionRes = await query<{
    id: string;
    staff_id: string;
    status: string;
    change_set_id: string | null;
    operation_type: string;
  }>(
    `SELECT id, staff_id, status, change_set_id::text, operation_type
       FROM public.staff_missions
      WHERE id = $1::uuid`,
    [request.missionId],
  );

  if (missionRes.rows.length === 0) {
    return { ok: false, reason: 'MISSION_NOT_FOUND' };
  }

  const mission = missionRes.rows[0];

  if (mission.staff_id !== auth.userId) {
    return { ok: false, reason: 'UNAUTHORIZED_FACULTY' };
  }

  if (mission.status !== 'AWAITING_CONFIRMATION') {
    return { ok: false, reason: 'MISSION_NOT_AWAITING_CONFIRMATION', changeSetVersion: 0 };
  }

  // 2. Verify the change-set ID matches the mission's linked change-set
  if (mission.change_set_id !== request.changeSetId) {
    return { ok: false, reason: 'CHANGE_SET_MISMATCH' };
  }

  // 3. Confirm the change-set (hash binding + immutability check)
  const confirmResult = await confirmChangeSet({
    changeSetId: request.changeSetId,
    expectedHash: request.changeHash,
    staffId: request.staffId,
    staffName: request.staffName,
    ipAddress: request.ipAddress,
    userAgent: request.userAgent,
  });

  if (!confirmResult.ok) {
    return { ok: false, reason: confirmResult.reason };
  }

  // 4. Confirm the mission (transitions to CONFIRMED)
  const confirmedMission = await confirmMission({
    missionId: request.missionId,
    changeSetId: request.changeSetId,
    staffId: request.staffId,
    staffName: request.staffName,
    ipAddress: request.ipAddress,
    userAgent: request.userAgent,
  });

  // 5. Build confirmation payload for audit binding
  const payload: ConfirmationPayload = {
    missionId: request.missionId,
    changeSetId: request.changeSetId,
    changeSetVersion: request.changeSetVersion,
    changeHash: request.changeHash,
    staffId: request.staffId,
    staffName: request.staffName,
    operationType: mission.operation_type as any,
    confirmedAt: new Date().toISOString(),
    ipAddress: request.ipAddress,
    userAgent: request.userAgent,
  };

  // 6. Audit the confirmation
  await addAudit({
    action: 'faculty_confirmation_processed',
    userId: auth.userId,
    role: auth.role,
    details: {
      missionId: request.missionId,
      changeSetId: request.changeSetId,
      changeSetVersion: request.changeSetVersion,
      changeHash: request.changeHash,
      confirmedAt: payload.confirmedAt,
    },
    requestId: request.missionId,
  });

  // 7. Publish notification that operation is confirmed (not yet executed)
  await publishNotification({
    eventType: 'faculty_operation_confirmed',
    scope: `user:${auth.userId}`,
    payload: {
      missionId: request.missionId,
      operationType: confirmedMission.operationType,
      status: 'CONFIRMED',
      awaitingExecution: true,
    },
    title: 'Operation confirmed',
    message: `Your ${confirmedMission.operationType} operation has been confirmed and is awaiting execution.`,
    channels: ['in_app'],
    priority: 'normal',
    actorRole: 'faculty',
    actorId: auth.userId,
  }).catch(() => {});

  return {
    ok: true,
    payload,
    changeSetVersion: request.changeSetVersion,
  };
}

/** Reject a mission (transitions to REJECTED). */
export async function rejectMission({
  missionId,
  auth,
  reason,
}: {
  missionId: string;
  auth: AuthContext;
  reason: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const missionRes = await query<{
    id: string;
    staff_id: string;
    status: string;
  }>(
    `SELECT id, staff_id, status FROM public.staff_missions WHERE id = $1::uuid`,
    [missionId],
  );

  if (missionRes.rows.length === 0) {
    return { ok: false, reason: 'MISSION_NOT_FOUND' };
  }

  const mission = missionRes.rows[0];
  if (mission.staff_id !== auth.userId) {
    return { ok: false, reason: 'UNAUTHORIZED_FACULTY' };
}
if (mission.status !== 'AWAITING_CONFIRMATION' && mission.status !== 'NEEDS_CORRECTION') {
    return { ok: false, reason: 'MISSION_NOT_REJECTABLE' };
  }

  await query(
    `UPDATE public.staff_missions
       SET status = 'REJECTED', updated_at = NOW()
     WHERE id = $1::uuid`,
    [missionId],
  );

  await addAudit({
    action: 'faculty_mission_rejected',
    userId: auth.userId,
    role: auth.role,
    details: { missionId, reason },
    requestId: missionId,
  });

  return { ok: true };
}

/** Request correction (transitions to NEEDS_CORRECTION). */
export async function requestCorrection({
  missionId,
  auth,
  correctionNote,
}: {
  missionId: string;
  auth: AuthContext;
  correctionNote: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const missionRes = await query<{
    id: string;
    staff_id: string;
    status: string;
  }>(
    `SELECT id, staff_id, status FROM public.staff_missions WHERE id = $1::uuid`,
    [missionId],
  );

  if (missionRes.rows.length === 0) {
    return { ok: false, reason: 'MISSION_NOT_FOUND' };
  }

  const mission = missionRes.rows[0];
  if (mission.staff_id !== auth.userId) {
    return { ok: false, reason: 'UNAUTHORIZED_FACULTY' };
}

if (mission.status !== 'AWAITING_CONFIRMATION' && mission.status !== 'VALIDATING') {
    return { ok: false, reason: 'MISSION_NOT_CORRECTABLE' };
  }

  await query(
    `UPDATE public.staff_missions
       SET status = 'NEEDS_CORRECTION',
           failure_info = failure_info || $2::jsonb,
           updated_at = NOW()
     WHERE id = $1::uuid`,
    [missionId, JSON.stringify({ correctionNote, requestedAt: new Date().toISOString() })],
  );

  await addAudit({
    action: 'faculty_mission_correction_requested',
    userId: auth.userId,
    role: auth.role,
    details: { missionId, correctionNote },
    requestId: missionId,
  });

  return { ok: true };
}

/** Save mission for later (transitions to SAVED_FOR_LATER). */
export async function saveForLater({
  missionId,
  auth,
}: {
  missionId: string;
  auth: AuthContext;
}): Promise<{ ok: boolean; reason?: string }> {
  const missionRes = await query<{
    id: string;
    staff_id: string;
    status: string;
  }>(
    `SELECT id, staff_id, status FROM public.staff_missions WHERE id = $1::uuid`,
    [missionId],
  );

  if (missionRes.rows.length === 0) {
    return { ok: false, reason: 'MISSION_NOT_FOUND' };
  }

  const mission = missionRes.rows[0];
  if (mission.staff_id !== auth.userId) {
    return { ok: false, reason: 'UNAUTHORIZED_FACULTY' };
}

if (!['REQUESTED', 'PREPARING', 'VALIDATING', 'NEEDS_CORRECTION'].includes(mission.status)) {
    return { ok: false, reason: 'MISSION_NOT_SAVABLE' };
  }

  await query(
    `UPDATE public.staff_missions
       SET status = 'SAVED_FOR_LATER', updated_at = NOW()
     WHERE id = $1::uuid`,
    [missionId],
  );

  await addAudit({
    action: 'faculty_mission_saved_for_later',
    userId: auth.userId,
    role: auth.role,
    details: { missionId },
    requestId: missionId,
  });

  return { ok: true };
}

/** Resume a saved mission (transitions back to REQUESTED). */
export async function resumeMission({
  missionId,
  auth,
}: {
  missionId: string;
  auth: AuthContext;
}): Promise<{ ok: boolean; reason?: string }> {
  const missionRes = await query<{
    id: string;
    staff_id: string;
    status: string;
  }>(
    `SELECT id, staff_id, status FROM public.staff_missions WHERE id = $1::uuid`,
    [missionId],
  );

  if (missionRes.rows.length === 0) {
    return { ok: false, reason: 'MISSION_NOT_FOUND' };
  }

  const mission = missionRes.rows[0];
  if (mission.staff_id !== auth.userId) {
    return { ok: false, reason: 'UNAUTHORIZED_FACULTY' };
}

if (mission.status !== 'SAVED_FOR_LATER') {
    return { ok: false, reason: 'MISSION_NOT_SAVED' };
  }

  await query(
    `UPDATE public.staff_missions
       SET status = 'REQUESTED', updated_at = NOW()
     WHERE id = $1::uuid`,
    [missionId],
  );

  await addAudit({
    action: 'faculty_mission_resumed',
    userId: auth.userId,
    role: auth.role,
    details: { missionId },
    requestId: missionId,
  });

  return { ok: true };
}
